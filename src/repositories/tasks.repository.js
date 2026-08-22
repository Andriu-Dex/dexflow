const pool = require('../config/database');

async function findAllActive(userId) {
  // Return all tasks that are not soft-deleted
  const result = await pool.query(`
    SELECT t.*, c.name as column_name, s.name as subject_name, s.color as subject_color, p.name as priority_name, p.color as priority_color, p.icon as priority_icon 
    FROM tasks t
    LEFT JOIN columns c ON t.column_id = c.id
    LEFT JOIN subjects s ON t.subject_id = s.id
    LEFT JOIN priorities p ON t.priority_id = p.id
    WHERE t.user_id = $1 AND t.deleted_at IS NULL
    ORDER BY t.position_order ASC, t.created_at DESC
  `, [userId]);
  return result.rows;
}

async function findById(userId, id) {
  const result = await pool.query('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rows[0] || null;
}

async function create(userId, { name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order }) {
  const result = await pool.query(
    `INSERT INTO tasks (user_id, name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order) 
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [userId, name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order || 0]
  );
  return result.rows[0];
}

async function update(userId, id, { name, notes, due_date, assignee, column_id, subject_id, priority_id }) {
  const result = await pool.query(
    `UPDATE tasks SET name = $1, notes = $2, due_date = $3, assignee = $4, column_id = $5, subject_id = $6, priority_id = $7, updated_at = CURRENT_TIMESTAMP 
     WHERE id = $8 AND user_id = $9 RETURNING *`,
    [name, notes, due_date, assignee, column_id, subject_id, priority_id, id, userId]
  );
  return result.rows[0] || null;
}

async function reorder(userId, id, columnId, positionOrder) {
  const result = await pool.query(
    'UPDATE tasks SET column_id = $1, position_order = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 AND user_id = $4 RETURNING *',
    [columnId, positionOrder, id, userId]
  );
  return result.rows[0] || null;
}

async function softDelete(userId, id) {
  const result = await pool.query(
    'UPDATE tasks SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId]
  );
  return result.rowCount > 0;
}

async function restore(userId, id) {
  const result = await pool.query(
    'UPDATE tasks SET deleted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId]
  );
  return result.rowCount > 0;
}

async function hardDelete(userId, id) {
  const result = await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  return result.rowCount > 0;
}

module.exports = {
  findAllActive,
  findById,
  create,
  update,
  reorder,
  softDelete,
  restore,
  hardDelete
};
