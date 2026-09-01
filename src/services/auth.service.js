const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const config = require('../config/env');
const pool = require('../config/database');
const userRepository = require('../repositories/users.repository');
const onboardingRepository = require('../repositories/onboarding.repository');
const emailAdapter = require('../integrations/email.adapter');
const logger = require('../utils/logger');
const { UnauthorizedError, ConflictError } = require('../errors/AppError');

const googleClient = new OAuth2Client(config.google.clientId);

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email },
    config.jwt.secret,
    { expiresIn: '7d' }
  );
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatar_url
  };
}

async function register({ name, email, password }) {
  const existingUser = await userRepository.findByEmail(email);
  if (existingUser) {
    throw new ConflictError('El correo electrónico ya está registrado.');
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await userRepository.create({
      name,
      email,
      password_hash: passwordHash
    }, client);
    await onboardingRepository.createPersonalBoard(user, client);
    await client.query('COMMIT');

    const token = generateToken(user);
    return { user: toPublicUser(user), token };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('El correo electrónico ya está registrado.');
    }
    throw error;
  } finally {
    client.release();
  }
}

async function login({ email, password }) {
  const user = await userRepository.findByEmail(email);

  if (!user || !user.password_hash) {
    throw new UnauthorizedError('Credenciales incorrectas.');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new UnauthorizedError('Credenciales incorrectas.');
  }

  const token = generateToken(user);
  return { user: toPublicUser(user), token };
}

async function googleLogin({ idToken }) {
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: config.google.clientId
    });
    payload = ticket.getPayload();
  } catch (error) {
    throw new UnauthorizedError('El token de Google es inválido o ha expirado.');
  }

  const { email, email_verified: emailVerified, name, sub: googleId, picture: avatarUrl } = payload;
  if (!email || !emailVerified) {
    throw new UnauthorizedError('Google no pudo verificar el correo electrónico.');
  }

  let user = await userRepository.findByEmail(email);
  if (user) {
    if (user.google_id && user.google_id !== googleId) {
      throw new UnauthorizedError('La cuenta de Google no coincide con el usuario registrado.');
    }
    if (!user.google_id) {
      user = await userRepository.linkGoogleIdentity(user.id, googleId, avatarUrl);
      if (!user) {
        throw new UnauthorizedError('No se pudo vincular la cuenta de Google.');
      }
    }
  } else {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      user = await userRepository.create({
        email,
        name,
        google_id: googleId,
        avatar_url: avatarUrl
      }, client);
      await onboardingRepository.createPersonalBoard(user, client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const token = generateToken(user);
  return { user: toPublicUser(user), token };
}

async function forgotPassword({ email }) {
  const user = await userRepository.findByEmail(email);

  if (!user || !user.password_hash) return;

  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await userRepository.updateResetToken(user.id, resetTokenHash, expiresAt);

  try {
    await emailAdapter.sendPasswordResetEmail({
      recipient: user.email,
      recipientName: user.name,
      token: resetToken
    });
  } catch (error) {
    logger.error('Password reset email delivery failed', error);
    try {
      await userRepository.clearResetToken(user.id);
    } catch (cleanupError) {
      logger.error('Failed to invalidate an undelivered password reset token', cleanupError);
    }
  }
}

async function resetPassword({ token, newPassword }) {
  const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await userRepository.findByResetTokenHash(resetTokenHash);

  if (!user || !user.reset_token_expires || new Date() > user.reset_token_expires) {
    throw new UnauthorizedError('El token es inválido o ha expirado.');
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(newPassword, salt);

  await userRepository.updatePassword(user.id, passwordHash);
}

async function logout(token) {
  const decoded = jwt.verify(token, config.jwt.secret);
  const expiresAt = new Date(decoded.exp * 1000);
  await userRepository.revokeToken(token, expiresAt);
}

module.exports = {
  register,
  login,
  googleLogin,
  forgotPassword,
  resetPassword,
  logout
};
