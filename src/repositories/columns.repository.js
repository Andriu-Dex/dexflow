const pool = require('../config/database');
const { placeId } = require('../utils/order');

async function findAll(userId) {
  const result = await pool.query(
    'SELECT * FROM columns WHERE user_id = $1 ORDER BY position_order ASC, id ASC',
    [userId]
  );
  return result.rows;
}

async function findById(userId, id) {
  const result = await pool.query('SELECT * FROM columns WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rows[0] || null;
}

async function create(userId, { name, color, is_done }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('columns_order'), $1)", [userId]);
    const positionResult = await client.query(
      'SELECT COALESCE(MAX(position_order), -1) + 1 AS next_position FROM columns WHERE user_id = $1',
      [userId]
    );
    const result = await client.query(
      'INSERT INTO columns (user_id, name, color, position_order, is_done) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [userId, name, color, positionResult.rows[0].next_position, is_done || false]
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

async function update(userId, id, { name, color, is_done }) {
  const result = await pool.query(
    'UPDATE columns SET name = $1, color = $2, is_done = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 AND user_id = $5 RETURNING *',
    [name, color, is_done, id, userId]
  );
  return result.rows[0] || null;
}

async function updateOrder(userId, id, newPositionOrder) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('columns_order'), $1)", [userId]);
    const result = await client.query(
      'SELECT id FROM columns WHERE user_id = $1 ORDER BY position_order ASC, id ASC FOR UPDATE',
      [userId]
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
         WHERE id = $2 AND user_id = $3
         RETURNING *`,
        [position, columnId, userId]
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
