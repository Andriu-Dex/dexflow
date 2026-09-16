const pool = require('../config/database');

function getScope(userId, boardId) {
  return boardId === undefined
    ? { column: 'user_id', value: userId }
    : { column: 'board_id', value: boardId };
}

async function findAllSubjects(userId, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM subjects WHERE ${scope.column} = $1 ORDER BY name ASC`,
    [scope.value]
  );
  return result.rows;
}

async function findSubjectById(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM subjects WHERE id = $1 AND ${scope.column} = $2`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function createSubject(userId, { name, color }, boardId) {
  const result = boardId === undefined
    ? await pool.query(
      'INSERT INTO subjects (user_id, name, color) VALUES ($1, $2, $3) RETURNING *',
      [userId, name, color]
    )
    : await pool.query(
      'INSERT INTO subjects (user_id, board_id, name, color) VALUES ($1, $2, $3, $4) RETURNING *',
      [userId, boardId, name, color]
    );
  return result.rows[0];
}

async function updateSubject(userId, id, { name, color }, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `UPDATE subjects SET name = $1, color = $2 WHERE id = $3 AND ${scope.column} = $4 RETURNING *`,
    [name, color, id, scope.value]
  );
  return result.rows[0] || null;
}

async function deleteSubject(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `DELETE FROM subjects WHERE id = $1 AND ${scope.column} = $2 RETURNING id`,
    [id, scope.value]
  );
  return result.rowCount > 0;
}

async function findAllLabels(boardId, database = pool) {
  const result = await database.query(
    'SELECT id, board_id, name, color FROM labels WHERE board_id = $1 ORDER BY LOWER(name), id',
    [boardId]
  );
  return result.rows;
}

async function findLabelsByIds(boardId, labelIds, database = pool) {
  if (labelIds.length === 0) return [];
  const result = await database.query(
    `SELECT id, board_id, name, color
     FROM labels
     WHERE board_id = $1 AND id = ANY($2::int[])
     ORDER BY LOWER(name), id`,
    [boardId, labelIds]
  );
  return result.rows;
}

async function createLabel(userId, boardId, { name, color }) {
  const result = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES ($1, $2, $3, $4)
     RETURNING id, board_id, name, color`,
    [boardId, userId, name, color]
  );
  return result.rows[0];
}

async function updateLabel(boardId, id, { name, color }) {
  const result = await pool.query(
    `UPDATE labels
     SET name = $1, color = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3 AND board_id = $4
     RETURNING id, board_id, name, color`,
    [name, color, id, boardId]
  );
  return result.rows[0] || null;
}

async function deleteLabel(boardId, id) {
  const result = await pool.query(
    'DELETE FROM labels WHERE id = $1 AND board_id = $2 RETURNING id',
    [id, boardId]
  );
  return result.rowCount > 0;
}

// Priorities

async function findAllPriorities(userId, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM priorities WHERE ${scope.column} = $1 ORDER BY level DESC`,
    [scope.value]
  );
  return result.rows;
}

async function findPriorityById(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM priorities WHERE id = $1 AND ${scope.column} = $2`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function createPriority(userId, { name, color, icon, level }, boardId) {
  const result = boardId === undefined
    ? await pool.query(
      'INSERT INTO priorities (user_id, name, color, icon, level) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [userId, name, color, icon, level || 0]
    )
    : await pool.query(
      'INSERT INTO priorities (user_id, board_id, name, color, icon, level) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [userId, boardId, name, color, icon, level || 0]
    );
  return result.rows[0];
}

async function updatePriority(userId, id, { name, color, icon, level }, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `UPDATE priorities SET name = $1, color = $2, icon = $3, level = $4
     WHERE id = $5 AND ${scope.column} = $6 RETURNING *`,
    [name, color, icon, level || 0, id, scope.value]
  );
  return result.rows[0] || null;
}

async function deletePriority(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `DELETE FROM priorities WHERE id = $1 AND ${scope.column} = $2 RETURNING id`,
    [id, scope.value]
  );
  return result.rowCount > 0;
}

module.exports = {
  findAllSubjects,
  findSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
  findAllLabels,
  findLabelsByIds,
  createLabel,
  updateLabel,
  deleteLabel,
  findAllPriorities,
  findPriorityById,
  createPriority,
  updatePriority,
  deletePriority
};
