const pool = require('../config/db');

class UserRepository {
  async findByEmail(email) {
    const res = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    return res.rows[0];
  }

  async findById(id) {
    const res = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0];
  }

  async create(user) {
    const { email, name, password_hash, google_id, avatar_url } = user;
    const res = await pool.query(
      'INSERT INTO users (email, name, password_hash, google_id, avatar_url) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [email, name, password_hash, google_id, avatar_url]
    );
    return res.rows[0];
  }

  async setResetToken(email, token, expires) {
    const res = await pool.query(
      'UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE email = $3 RETURNING *',
      [token, expires, email]
    );
    return res.rows[0];
  }

  async findByResetToken(token) {
    const res = await pool.query(
      'SELECT * FROM users WHERE reset_token = $1 AND reset_token_expires > NOW()',
      [token]
    );
    return res.rows[0];
  }

  async updatePassword(userId, newPasswordHash) {
    const res = await pool.query(
      'UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL WHERE id = $2 RETURNING *',
      [newPasswordHash, userId]
    );
    return res.rows[0];
  }
}

module.exports = new UserRepository();
