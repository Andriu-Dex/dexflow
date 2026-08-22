const pool = require('../config/database');

async function findAll(userId) {
  const result = await pool.query('SELECT * FROM columns WHERE user_id = $1 ORDER BY position_order ASC', [userId]);
  return result.rows;
}

async function findById(userId, id) {
  const result = await pool.query('SELECT * FROM columns WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rows[0] || null;
}

async function create(userId, { name, color, position_order, is_done }) {
  const result = await pool.query(
    'INSERT INTO columns (user_id, name, color, position_order, is_done) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [userId, name, color, position_order || 0, is_done || false]
  );
  return result.rows[0];
}

async function update(userId, id, { name, color, is_done }) {
  const result = await pool.query(
    'UPDATE columns SET name = $1, color = $2, is_done = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 AND user_id = $5 RETURNING *',
    [name, color, is_done, id, userId]
  );
  return result.rows[0] || null;
}

async function updateOrder(userId, id, newPositionOrder) {
  const result = await pool.query(
    'UPDATE columns SET position_order = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND user_id = $3 RETURNING *',
    [newPositionOrder, id, userId]
  );
  return result.rows[0] || null;
}

async function deleteColumn(userId, id) {
  // It will fail if ON DELETE RESTRICT catches tasks referencing it.
  const result = await pool.query('DELETE FROM columns WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  return result.rowCount > 0;
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  updateOrder,
  deleteColumn
};
