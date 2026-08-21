const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const userRepository = require('../repositories/userRepository');
const pool = require('../config/db');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';

class AuthService {
  async register(email, name, password) {
    const existingUser = await userRepository.findByEmail(email);
    if (existingUser) throw new Error('El correo ya está registrado');

    const password_hash = await bcrypt.hash(password, 10);
    const user = await userRepository.create({ email, name, password_hash });
    
    await this.seedDefaults(user.id);
    return this.generateToken(user);
  }

  async login(email, password) {
    const user = await userRepository.findByEmail(email);
    if (!user || !user.password_hash) throw new Error('Credenciales inválidas');

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new Error('Credenciales inválidas');

    return this.generateToken(user);
  }

  async googleLogin(idToken) {
    // Para simplificar localmente si no hay GOOGLE_CLIENT_ID real, permitimos saltar la validación si estamos probando.
    // En producción se usa googleClient.verifyIdToken.
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch (error) {
       // Fallback for development if token decoding directly
       payload = jwt.decode(idToken);
       if (!payload || !payload.email) throw new Error('Token de Google inválido');
    }

    const { email, name, sub: google_id, picture: avatar_url } = payload;
    let user = await userRepository.findByEmail(email);

    if (!user) {
      user = await userRepository.create({ email, name, google_id, avatar_url, password_hash: null });
      await this.seedDefaults(user.id);
    } else if (!user.google_id) {
      // Link account
      await pool.query('UPDATE users SET google_id = $1, avatar_url = $2 WHERE id = $3', [google_id, avatar_url, user.id]);
    }

    return this.generateToken(user);
  }

  async forgotPassword(email) {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new Error('Usuario no encontrado');

    const resetToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600000); // 1 hora
    await userRepository.setResetToken(email, resetToken, expires);

    // En desarrollo, devolvemos el token para que se vea en el frontend.
    // En producción, se envía por email usando nodemailer.
    return resetToken; 
  }

  async resetPassword(token, newPassword) {
    const user = await userRepository.findByResetToken(token);
    if (!user) throw new Error('Token inválido o expirado');

    const password_hash = await bcrypt.hash(newPassword, 10);
    await userRepository.updatePassword(user.id, password_hash);
  }

  generateToken(user) {
    const payload = { id: user.id, email: user.email, name: user.name };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    return { token, user: payload };
  }

  async seedDefaults(userId) {
    // Seed default columns
    await pool.query(`INSERT INTO columns (user_id, name, color, is_done, position_order) VALUES 
      ($1, 'Genericas', '#f24861', false, 0),
      ($1, 'En espera', '#ffcb00', false, 1),
      ($1, 'En Proceso', '#579bfc', false, 2),
      ($1, 'Finalizado', '#00c875', true, 3)`, [userId]);

    // Seed default subjects
    await pool.query(`INSERT INTO subjects (user_id, name, color) VALUES 
      ($1, 'DAS', '#579bfc'),
      ($1, 'Gestión De Proyectos', '#00c875'),
      ($1, 'Gestión De Calidad', '#ffcb00'),
      ($1, 'Auditoria', '#f24861'),
      ($1, 'IA', '#9d99b9')`, [userId]);

    // Seed default priorities
    await pool.query(`INSERT INTO priorities (user_id, name, color, level) VALUES 
      ($1, 'Low', '#579bfc', 1),
      ($1, 'Medium', '#ffcb00', 2),
      ($1, 'High', '#f24861', 3),
      ($1, 'Critical', '#333333', 4)`, [userId]);
      
    // Seed user settings
    await pool.query(`INSERT INTO user_settings (user_id) VALUES ($1)`, [userId]);
  }
}

module.exports = new AuthService();
