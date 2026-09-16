const pool = require('../config/database');
const { placeId } = require('../utils/order');

function getScope(userId, boardId) {
  return boardId === undefined
    ? { column: 'user_id', value: userId, lockName: 'tasks_order_user' }
    : { column: 'board_id', value: boardId, lockName: 'tasks_order_board' };
}

const memberSelection = `
  COALESCE(assigned.members, '[]'::jsonb) AS members
`;

const memberJoin = `
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'user_id', assigned_user.id,
        'name', assigned_user.name,
        'email', assigned_user.email,
        'avatar_url', assigned_user.avatar_url
      )
      ORDER BY LOWER(assigned_user.name), assigned_user.id
    ) AS members
    FROM card_members cm
    JOIN users assigned_user ON assigned_user.id = cm.user_id
    WHERE cm.task_id = t.id AND cm.board_id = t.board_id
  ) assigned ON TRUE
`;

async function findAllActive(userId, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  // Return all tasks that are not soft-deleted
  const result = await database.query(`
    SELECT t.*, c.name as column_name, s.name as subject_name, s.color as subject_color,
      p.name as priority_name, p.color as priority_color, p.icon as priority_icon,
      ${memberSelection}
    FROM tasks t
    LEFT JOIN columns c ON t.column_id = c.id
    LEFT JOIN subjects s ON t.subject_id = s.id
    LEFT JOIN priorities p ON t.priority_id = p.id
    ${memberJoin}
    WHERE t.${scope.column} = $1 AND t.deleted_at IS NULL
    ORDER BY c.position_order ASC, c.id ASC, t.position_order ASC, t.created_at ASC, t.id ASC
  `, [scope.value]);
  return result.rows;
}

async function findById(userId, id, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `SELECT t.*, ${memberSelection}
     FROM tasks t
     ${memberJoin}
     WHERE t.id = $1 AND t.${scope.column} = $2 AND t.deleted_at IS NULL`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function findByIdForUpdate(userId, id, boardId, database) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `SELECT id, board_id
     FROM tasks
     WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function findMemberIds(taskId, boardId, database = pool) {
  const result = await database.query(
    `SELECT cm.user_id
     FROM card_members cm
     WHERE cm.task_id = $1 AND cm.board_id = $2
     ORDER BY cm.user_id`,
    [taskId, boardId]
  );
  return result.rows.map((row) => row.user_id);
}

async function replaceMembers(taskId, boardId, assignedBy, memberIds, database) {
  await database.query(
    'DELETE FROM card_members WHERE task_id = $1 AND board_id = $2',
    [taskId, boardId]
  );
  if (memberIds.length === 0) return;
  await database.query(
    `INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
     SELECT $1, $2, member_id, $3
     FROM UNNEST($4::int[]) AS member_id`,
    [taskId, boardId, assignedBy, memberIds]
  );
}

async function create(
  userId,
  { name, notes, due_date, assignee, member_ids, column_id, subject_id, priority_id },
  boardId,
  database
) {
  const managesTransaction = !database;
  const client = database || await pool.connect();
  const scope = getScope(userId, boardId);

  try {
    if (managesTransaction) await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', [scope.lockName, scope.value]);
    const positionResult = await client.query(
      `SELECT COALESCE(MAX(position_order), -1) + 1 AS next_position
       FROM tasks
       WHERE ${scope.column} = $1 AND column_id = $2 AND deleted_at IS NULL`,
      [scope.value, column_id]
    );
    const values = [
      userId,
      name,
      notes,
      due_date,
      assignee || '',
      column_id,
      subject_id,
      priority_id,
      positionResult.rows[0].next_position
    ];
    const result = boardId === undefined
      ? await client.query(
        `INSERT INTO tasks (user_id, name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        values
      )
      : await client.query(
        `INSERT INTO tasks (user_id, board_id, name, notes, due_date, assignee, column_id, subject_id, priority_id, position_order)
         VALUES ($1, $10, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [...values, boardId]
      );
    if (boardId !== undefined && member_ids !== undefined) {
      await replaceMembers(result.rows[0].id, boardId, userId, member_ids, client);
    }
    if (managesTransaction) await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    if (managesTransaction) await client.query('ROLLBACK');
    throw error;
  } finally {
    if (managesTransaction) client.release();
  }
}

async function update(
  userId,
  id,
  { name, notes, due_date, assignee, member_ids, column_id, subject_id, priority_id },
  boardId,
  database = pool
) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `UPDATE tasks SET name = $1, notes = $2, due_date = $3,
       assignee = COALESCE($4, assignee), column_id = $5, subject_id = $6,
       priority_id = $7, updated_at = CURRENT_TIMESTAMP
     WHERE id = $8 AND ${scope.column} = $9 AND deleted_at IS NULL RETURNING *`,
    [name, notes, due_date, assignee, column_id, subject_id, priority_id, id, scope.value]
  );
  if (result.rows[0] && boardId !== undefined && member_ids !== undefined) {
    await replaceMembers(id, boardId, userId, member_ids, database);
  }
  return result.rows[0] || null;
}

async function reorder(userId, id, columnId, positionOrder, boardId) {
  const client = await pool.connect();
  const scope = getScope(userId, boardId);

  async function updatePositions(targetColumnId, taskIds) {
    let movedTask = null;

    for (const [position, taskId] of taskIds.entries()) {
      const result = await client.query(
        `UPDATE tasks
         SET column_id = $1, position_order = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND ${scope.column} = $4 AND deleted_at IS NULL
         RETURNING *`,
        [targetColumnId, position, taskId, scope.value]
      );
      if (taskId === id) movedTask = result.rows[0];
    }

    return movedTask;
  }

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', [scope.lockName, scope.value]);

    const targetColumnResult = await client.query(
      `SELECT id FROM columns WHERE id = $1 AND ${scope.column} = $2 FOR UPDATE`,
      [columnId, scope.value]
    );
    if (targetColumnResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const taskResult = await client.query(
      `SELECT id, column_id FROM tasks WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NULL FOR UPDATE`,
      [id, scope.value]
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
       WHERE ${scope.column} = $1 AND column_id = ANY($2::int[]) AND deleted_at IS NULL
       ORDER BY column_id ASC, position_order ASC, created_at ASC, id ASC
       FOR UPDATE`,
      [scope.value, columnIds]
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

async function softDelete(userId, id, boardId) {
  const scope = getScope(userId, boardId);
  const result = await pool.query(
    `UPDATE tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, scope.value]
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
  findByIdForUpdate,
  findMemberIds,
  create,
  update,
  reorder,
  softDelete,
  restore,
  hardDelete
};
