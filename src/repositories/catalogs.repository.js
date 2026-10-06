const pool = require('../config/database');
const { NotFoundError } = require('../errors/AppError');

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
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previous = await client.query(`SELECT name FROM subjects WHERE id = $1 AND ${scope.column} = $2 FOR UPDATE`, [id, scope.value]);
    if (!previous.rowCount) { await client.query('ROLLBACK'); return null; }
    const result = await client.query(
      `UPDATE subjects SET name = $1, color = $2 WHERE id = $3 AND ${scope.column} = $4 RETURNING *`,
      [name, color, id, scope.value]
    );
    await client.query(`UPDATE color_rules SET value_text = $1 WHERE ${scope.column} = $2 AND column_name = 'materia' AND value_text = $3`, [name, scope.value, previous.rows[0].name]);
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function deleteSubject(userId, id, boardId, replacementId = null) {
  const scope = getScope(userId, boardId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const options = await client.query(`SELECT id, name FROM subjects WHERE ${scope.column} = $1 ORDER BY id FOR UPDATE`, [scope.value]);
    if (!options.rows.some((option) => Number(option.id) === Number(id))) {
      await client.query('ROLLBACK');
      return false;
    }
    if (replacementId !== null && (Number(replacementId) === Number(id) || !options.rows.some((option) => Number(option.id) === Number(replacementId)))) {
      throw new NotFoundError('Selecciona otra opción de este tablero.');
    }
    await client.query(`UPDATE tasks SET subject_id = $1, updated_at = CURRENT_TIMESTAMP WHERE subject_id = $2 AND ${scope.column} = $3`, [replacementId, id, scope.value]);
    const removedName = options.rows.find((option) => Number(option.id) === Number(id)).name;
    if (replacementId !== null) {
      const replacementName = options.rows.find((option) => Number(option.id) === Number(replacementId)).name;
      await client.query(`UPDATE color_rules SET value_text = $1 WHERE ${scope.column} = $2 AND column_name = 'materia' AND value_text = $3`, [replacementName, scope.value, removedName]);
    } else {
      await client.query(`DELETE FROM color_rules WHERE ${scope.column} = $1 AND column_name = 'materia' AND value_text = $2`, [scope.value, removedName]);
    }
    await client.query(`DELETE FROM subjects WHERE id = $1 AND ${scope.column} = $2`, [id, scope.value]);
    await client.query('COMMIT');
    return true;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function getSubjectSettings(boardId) {
  const result = await pool.query('SELECT subject_label AS label FROM boards WHERE id = $1', [boardId]);
  return result.rows[0];
}

async function saveSubjectSettings(boardId, label) {
  const result = await pool.query('UPDATE boards SET subject_label = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING subject_label AS label', [label, boardId]);
  return result.rows[0];
}

async function findAllLabels(boardId, database = pool) {
  const result = await database.query(
    `SELECT label.id, label.board_id, label.name, label.color,
       (SELECT COUNT(*)::int FROM card_labels assignment WHERE assignment.board_id = label.board_id AND assignment.label_id = label.id) AS card_count
     FROM labels label WHERE label.board_id = $1 ORDER BY LOWER(label.name), label.id`,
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
  getSubjectSettings,
  saveSubjectSettings,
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
