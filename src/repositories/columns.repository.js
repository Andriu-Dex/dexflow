const pool = require('../config/database');
const { placeId } = require('../utils/order');

function getScope(userId, boardId) {
  return boardId === undefined
    ? { column: 'user_id', value: userId, lockName: 'columns_order_user' }
    : { column: 'board_id', value: boardId, lockName: 'columns_order_board' };
}

async function findAll(userId, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM columns WHERE ${scope.column} = $1 ORDER BY position_order ASC, id ASC`,
    [scope.value]
  );
  return result.rows;
}

async function findById(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `SELECT * FROM columns WHERE id = $1 AND ${scope.column} = $2`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function create(userId, { name, color, is_done }, boardId) {
  const client = await pool.connect();
  const scope = getScope(userId, boardId);

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', [scope.lockName, scope.value]);
    const positionResult = await client.query(
      `SELECT COALESCE(MAX(position_order), -1) + 1 AS next_position FROM columns WHERE ${scope.column} = $1`,
      [scope.value]
    );
    const result = boardId === undefined
      ? await client.query(
        'INSERT INTO columns (user_id, name, color, position_order, is_done) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [userId, name, color, positionResult.rows[0].next_position, is_done || false]
      )
      : await client.query(
        'INSERT INTO columns (user_id, board_id, name, color, position_order, is_done) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [userId, boardId, name, color, positionResult.rows[0].next_position, is_done || false]
      );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function update(userId, id, { name, color, is_done }, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `UPDATE columns SET name = $1, color = $2, is_done = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $4 AND ${scope.column} = $5 RETURNING *`,
    [name, color, is_done, id, scope.value]
  );
  return result.rows[0] || null;
}

async function updateOrder(userId, id, newPositionOrder, boardId) {
  const client = await pool.connect();
  const scope = getScope(userId, boardId);

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', [scope.lockName, scope.value]);
    const result = await client.query(
      `SELECT id FROM columns WHERE ${scope.column} = $1 ORDER BY position_order ASC, id ASC FOR UPDATE`,
      [scope.value]
    );
    const columnIds = result.rows.map((row) => row.id);

    if (!columnIds.includes(id)) {
      await client.query('ROLLBACK');
      return null;
    }

    const orderedIds = placeId(columnIds, id, newPositionOrder);
    let updatedColumn = null;

    for (const [position, columnId] of orderedIds.entries()) {
      const updateResult = await client.query(
        `UPDATE columns
         SET position_order = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2 AND ${scope.column} = $3
         RETURNING *`,
        [position, columnId, scope.value]
      );
      if (columnId === id) updatedColumn = updateResult.rows[0];
    }

    await client.query('COMMIT');
    return updatedColumn;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function deleteColumn(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  // It will fail if ON DELETE RESTRICT catches tasks referencing it.
  const result = await pool.query(
    `DELETE FROM columns WHERE id = $1 AND ${scope.column} = $2 RETURNING id`,
    [id, scope.value]
  );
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
