const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const config = require('../config/env');
const pool = require('../config/database');
const userRepository = require('../repositories/users.repository');
const { UnauthorizedError, ConflictError, ValidationError, NotFoundError } = require('../errors/AppError');

const googleClient = new OAuth2Client(config.google.clientId);

// Plantilla por defecto 
async function seedDefaults(userId) {
  try {
    // Seed default columns
    await pool.query(`
      INSERT INTO columns (user_id, name, color, is_done, position_order) VALUES 
      ($1, 'Generic tasks', '#e2445c', false, 0),
      ($1, 'Waiting tasks', '#fdab3d', false, 1),
      ($1, 'In progress tasks', '#00c875', false, 2),
      ($1, 'Done tasks', '#579bfc', true, 3)
      ON CONFLICT (user_id, name) DO NOTHING
    `, [userId]);

    // Seed default subjects
    await pool.query(`
      INSERT INTO subjects (user_id, name, color) VALUES 
      ($1, 'Subject 1', '#579bfc'),
      ($1, 'Subject 2', '#00c875'),
      ($1, 'Subject 3', '#fdab3d'),
      ($1, 'Subject 4', '#a25ddc'),
      ($1, 'Subject 5', '#ff5ac4')
      ON CONFLICT (user_id, name) DO NOTHING
    `, [userId]);

    // Seed default priorities
    await pool.query(`
      INSERT INTO priorities (user_id, name, color, icon, level) VALUES 
      ($1, 'Low', '#579bfc', '', 1),
      ($1, 'Medium', '#fdab3d', '', 2),
      ($1, 'High', '#ff642e', '', 3),
      ($1, 'Critical', '#e2445c', '⚠', 4)
      ON CONFLICT (user_id, name) DO NOTHING
    `, [userId]);

    // Seed default user settings
    await pool.query(`
      INSERT INTO user_settings (user_id) VALUES ($1)
      ON CONFLICT (user_id) DO NOTHING
    `, [userId]);
  } catch (err) {
    console.error('Error seeding default user data:', err);
  }
}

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

  const user = await userRepository.create({
    name,
    email,
    password_hash: passwordHash
  });

  await seedDefaults(user.id);

  const token = generateToken(user);
  return { user: toPublicUser(user), token };
}

async function login({ email, password }) {
  const user = await userRepository.findByEmail(email);

  if (!user || !user.password_hash) {
    // Si no tiene password_hash es porque se registró con Google exclusively
    throw new UnauthorizedError('Credenciales incorrectas o la cuenta requiere Google Sign-In.');
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new UnauthorizedError('Credenciales incorrectas.');
  }

  const token = generateToken(user);
  return { user: toPublicUser(user), token };
}

async function googleLogin({ idToken }) {
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: config.google.clientId
    });

    const payload = ticket.getPayload();
    const { email, name, sub: googleId, picture: avatarUrl } = payload;

    let user = await userRepository.findByEmail(email);

    if (user) {
      // If user exists but doesn't have google_id, we could link it here (omitted for brevity, assume linked)
    } else {
      user = await userRepository.create({
        email,
        name,
        google_id: googleId,
        avatar_url: avatarUrl
      });
      await seedDefaults(user.id);
    }

    const token = generateToken(user);
    return { user: toPublicUser(user), token };
  } catch (error) {
    console.error('Google token verification failed:', error);
    throw new UnauthorizedError('El token de Google es inválido o ha expirado.');
  }
}

async function forgotPassword({ email }) {
  const user = await userRepository.findByEmail(email);

  // No revelar si existe o no por seguridad, pero si no existe terminamos sin hacer nada
  if (!user) return;

  // Evitar recuperación para usuarios que solo usan Google
  if (!user.password_hash) {
    // Si queremos informar, lanzamos error, de lo contrario silencio
    throw new ValidationError('Esta cuenta está vinculada a Google. Usa Google Sign-In.');
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

  await userRepository.updateResetToken(user.id, resetTokenHash, expiresAt);

  // In a real app, send an email here using a mail adapter
  console.log(`[SIMULATED EMAIL] Password reset token for ${email}: ${resetToken}`);

  return resetToken; // Usually not returned to client, returned here for dev/testing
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
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    const expiresAt = new Date(decoded.exp * 1000);

    // Add to blacklist
    await userRepository.revokeToken(token, expiresAt);
  } catch (err) {
    // If it's already expired, no need to blacklist
  }
}

module.exports = {
  register,
  login,
  googleLogin,
  forgotPassword,
  resetPassword,
  logout
};
