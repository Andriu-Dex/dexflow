
const pool = require('../config/db');
class TaskRepository {
  async findAll(userId) {
    const res = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY position_order ASC', [userId]);
    return res.rows;
  }
  async findById(id, userId) {
    const res = await pool.query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
    return res.rows[0];
  }
  async create(data, userId) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map((_, i) => '$' + (i + 3)).join(', ');
    const res = await pool.query(`INSERT INTO tasks (user_id, ${keys.join(', ')}) VALUES ($1, ${placeholders}) RETURNING *`, [userId, ...values]);
    return res.rows[0];
  }
  async update(id, data, userId) {
    const keys = Object.keys(data);
    const values = Object.values(data);
    const sets = keys.map((k, i) => `${k} = $${i + 3}`).join(', ');
    const res = await pool.query(`UPDATE tasks SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`, [id, userId, ...values]);
    return res.rows[0];
  }
  async delete(id, userId) {
    await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
  }
}
module.exports = new TaskRepository();