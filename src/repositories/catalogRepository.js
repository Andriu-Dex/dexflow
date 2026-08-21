
const pool = require('../config/db');
class CatalogRepository {
  async getSubjects(userId) { const res = await pool.query('SELECT * FROM subjects WHERE user_id = $1', [userId]); return res.rows; }
  async getPriorities(userId) { const res = await pool.query('SELECT * FROM priorities WHERE user_id = $1 ORDER BY level ASC', [userId]); return res.rows; }
  async createSubject(data, userId) { const res = await pool.query('INSERT INTO subjects (user_id, name, color) VALUES ($1, $2, $3) RETURNING *', [userId, data.name, data.color]); return res.rows[0]; }
  async createPriority(data, userId) { const res = await pool.query('INSERT INTO priorities (user_id, name, color, icon, level) VALUES ($1, $2, $3, $4, $5) RETURNING *', [userId, data.name, data.color, data.icon, data.level]); return res.rows[0]; }
  async deleteSubject(id, userId) { await pool.query('DELETE FROM subjects WHERE id = $1 AND user_id = $2', [id, userId]); }
  async deletePriority(id, userId) { await pool.query('DELETE FROM priorities WHERE id = $1 AND user_id = $2', [id, userId]); }
}
module.exports = new CatalogRepository();