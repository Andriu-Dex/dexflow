const pool = require('../config/database');

async function findByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return result.rows[0] || null;
}

async function findById(id) {
  const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return result.rows[0] || null;
}

async function findByGoogleId(googleId) {
  const result = await pool.query('SELECT * FROM users WHERE google_id = $1', [googleId]);
  return result.rows[0] || null;
}

async function create(user) {
  const result = await pool.query(
    `INSERT INTO users (email, name, password_hash, google_id, avatar_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, email, name, avatar_url, created_at`,
    [user.email, user.name, user.password_hash, user.google_id, user.avatar_url]
  );
  return result.rows[0];
}

async function updateResetToken(userId, hash, expiresAt) {
  await pool.query(
    'UPDATE users SET reset_token_hash = $1, reset_token_expires = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
    [hash, expiresAt, userId]
  );
}

async function updatePassword(userId, passwordHash) {
  await pool.query(
    'UPDATE users SET password_hash = $1, reset_token_hash = NULL, reset_token_expires = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [passwordHash, userId]
  );
}

// === Blacklist (Revoked Tokens) ===

async function revokeToken(token, expiresAt) {
  // expiresAt should be a Date object
  await pool.query(
    'INSERT INTO revoked_tokens (token, expires_at) VALUES ($1, $2) ON CONFLICT (token) DO NOTHING',
    [token, expiresAt]
  );
}

async function isTokenRevoked(token) {
  const result = await pool.query('SELECT 1 FROM revoked_tokens WHERE token = $1', [token]);
  return result.rowCount > 0;
}

async function cleanUpRevokedTokens() {
  const result = await pool.query('DELETE FROM revoked_tokens WHERE expires_at < NOW()');
  return result.rowCount;
}

module.exports = {
  findByEmail,
  findById,
  findByGoogleId,
  create,
  updateResetToken,
  updatePassword,
  revokeToken,
  isTokenRevoked,
  cleanUpRevokedTokens
};

async function findByResetTokenHash(hash) {
  const result = await pool.query('SELECT * FROM users WHERE reset_token_hash = $1', [hash]);
  return result.rows[0] || null;
}
module.exports.findByResetTokenHash = findByResetTokenHash;

