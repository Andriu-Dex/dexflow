
const pool = require('../config/db');
class ColumnRepository {
  async findAll(userId) {
    const res = await pool.query('SELECT * FROM columns WHERE user_id = $1 ORDER BY position_order ASC', [userId]);
    return res.rows;
  }
  async findById(id, userId) {
    const res = await pool.query('SELECT * FROM columns WHERE id = $1 AND user_id = $2', [id, userId]);
    return res.rows[0];
  }
  async create(data, userId) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map((_, i) => '$' + (i + 3)).join(', ');
    const res = await pool.query(`INSERT INTO columns (user_id, ${keys.join(', ')}) VALUES ($1, ${placeholders}) RETURNING *`, [userId, ...values]);
    return res.rows[0];
  }
  async update(id, data, userId) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const sets = keys.map((k, i) => `${k} = $${i + 3}`).join(', ');
    const res = await pool.query(`UPDATE columns SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`, [id, userId, ...values]);
    return res.rows[0];
  }
  async delete(id, userId) {
    await pool.query('DELETE FROM columns WHERE id = $1 AND user_id = $2', [id, userId]);
  }
}
module.exports = new ColumnRepository();