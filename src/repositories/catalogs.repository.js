const pool = require('../config/database');

async function findAllSubjects(userId) {
  const result = await pool.query('SELECT * FROM subjects WHERE user_id = $1 ORDER BY name ASC', [userId]);
  return result.rows;
}

async function findSubjectById(userId, id) {
  const result = await pool.query(
    'SELECT * FROM subjects WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return result.rows[0] || null;
}

async function createSubject(userId, { name, color }) {
  const result = await pool.query(
    'INSERT INTO subjects (user_id, name, color) VALUES ($1, $2, $3) RETURNING *',
    [userId, name, color]
  );
  return result.rows[0];
}

async function updateSubject(userId, id, { name, color }) {
  const result = await pool.query(
    'UPDATE subjects SET name = $1, color = $2 WHERE id = $3 AND user_id = $4 RETURNING *',
    [name, color, id, userId]
  );
  return result.rows[0] || null;
}

async function deleteSubject(userId, id) {
  const result = await pool.query('DELETE FROM subjects WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  return result.rowCount > 0;
}

// Priorities

async function findAllPriorities(userId) {
  const result = await pool.query('SELECT * FROM priorities WHERE user_id = $1 ORDER BY level DESC', [userId]);
  return result.rows;
}

async function findPriorityById(userId, id) {
  const result = await pool.query(
    'SELECT * FROM priorities WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return result.rows[0] || null;
}

async function createPriority(userId, { name, color, icon, level }) {
  const result = await pool.query(
    'INSERT INTO priorities (user_id, name, color, icon, level) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [userId, name, color, icon, level || 0]
  );
  return result.rows[0];
}

async function updatePriority(userId, id, { name, color, icon, level }) {
  const result = await pool.query(
    'UPDATE priorities SET name = $1, color = $2, icon = $3, level = $4 WHERE id = $5 AND user_id = $6 RETURNING *',
    [name, color, icon, level || 0, id, userId]
  );
  return result.rows[0] || null;
}

async function deletePriority(userId, id) {
  const result = await pool.query('DELETE FROM priorities WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  return result.rowCount > 0;
}

module.exports = {
  findAllSubjects,
  findSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
  findAllPriorities,
  findPriorityById,
  createPriority,
  updatePriority,
  deletePriority
};
