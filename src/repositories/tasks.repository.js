const pool = require('../config/database');
const { placeId } = require('../utils/order');

async function findAllActive(userId) {
  // Return all tasks that are not soft-deleted
  const result = await pool.query(`
    SELECT t.*, c.name as column_name, s.name as subject_name, s.color as subject_color, p.name as priority_name, p.color as priority_color, p.icon as priority_icon 
    FROM tasks t
    LEFT JOIN columns c ON t.column_id = c.id
    LEFT JOIN subjects s ON t.subject_id = s.id
    LEFT JOIN priorities p ON t.priority_id = p.id
    WHERE t.user_id = $1 AND t.deleted_at IS NULL
    ORDER BY c.position_order ASC, c.id ASC, t.position_order ASC, t.created_at ASC, t.id ASC
  `, [userId]);
  return result.rows;
}

async function findById(userId, id) {
  const result = await pool.query(
    'SELECT * FROM tasks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
    [id, userId]
  );
  return result.rows[0] || null;
}

async function create(userId, { name, notes, due_date, assignee, column_id, subject_id, priority_id }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('tasks_order'), $1)", [userId]);
    const positionResult = await client.query(
      `SELECT COALESCE(MAX(position_order), -1) + 1 AS next_position
       FROM tasks
       WHERE user_id = $1 AND column_id = $2 AND deleted_at IS NULL`,
      [userId, column_id]
    );
    const result = await client.query(
      `INSERT INTO tasks (user_id, name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        userId,
        name,
        notes,
        due_date,
        assignee,
        column_id,
        subject_id,
        priority_id,
        positionResult.rows[0].next_position
      ]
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

async function update(userId, id, { name, notes, due_date, assignee, column_id, subject_id, priority_id }) {
  const result = await pool.query(
    `UPDATE tasks SET name = $1, notes = $2, due_date = $3, assignee = $4, column_id = $5, subject_id = $6, priority_id = $7, updated_at = CURRENT_TIMESTAMP 
     WHERE id = $8 AND user_id = $9 AND deleted_at IS NULL RETURNING *`,
    [name, notes, due_date, assignee, column_id, subject_id, priority_id, id, userId]
  );
  return result.rows[0] || null;
}

async function reorder(userId, id, columnId, positionOrder) {
  const client = await pool.connect();

  async function updatePositions(targetColumnId, taskIds) {
    let movedTask = null;

    for (const [position, taskId] of taskIds.entries()) {
      const result = await client.query(
        `UPDATE tasks
         SET column_id = $1, position_order = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND user_id = $4 AND deleted_at IS NULL
         RETURNING *`,
        [targetColumnId, position, taskId, userId]
      );
      if (taskId === id) movedTask = result.rows[0];
    }

    return movedTask;
  }

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('tasks_order'), $1)", [userId]);

    const targetColumnResult = await client.query(
      'SELECT id FROM columns WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [columnId, userId]
    );
    if (targetColumnResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const taskResult = await client.query(
      'SELECT id, column_id FROM tasks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE',
      [id, userId]
    );
    if (taskResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const sourceColumnId = taskResult.rows[0].column_id;
    const columnIds = [...new Set([sourceColumnId, columnId])].sort((a, b) => a - b);
    const tasksResult = await client.query(
      `SELECT id, column_id
       FROM tasks
       WHERE user_id = $1 AND column_id = ANY($2::int[]) AND deleted_at IS NULL
       ORDER BY column_id ASC, position_order ASC, created_at ASC, id ASC
       FOR UPDATE`,
      [userId, columnIds]
    );

    let movedTask;
    if (sourceColumnId === columnId) {
      const taskIds = tasksResult.rows.map((row) => row.id);
      movedTask = await updatePositions(columnId, placeId(taskIds, id, positionOrder));
    } else {
      const sourceTaskIds = tasksResult.rows
        .filter((row) => row.column_id === sourceColumnId && row.id !== id)
        .map((row) => row.id);
      const targetTaskIds = tasksResult.rows
        .filter((row) => row.column_id === columnId && row.id !== id)
        .map((row) => row.id);

      await updatePositions(sourceColumnId, sourceTaskIds);
      movedTask = await updatePositions(columnId, placeId(targetTaskIds, id, positionOrder));
    }

    await client.query('COMMIT');
    return movedTask;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function softDelete(userId, id) {
  const result = await pool.query(
    `UPDATE tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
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
