const pool = require('../config/database');
const { placeId } = require('../utils/order');
const assetCleanupRepository = require('./asset-cleanup.repository');

function getScope(userId, boardId) {
  return boardId === undefined
    ? { column: 'user_id', value: userId, lockName: 'tasks_order_user' }
    : { column: 'board_id', value: boardId, lockName: 'tasks_order_board' };
}

function legacyDueDateToUtc(dueDate) {
  return dueDate ? `${dueDate}T23:59:59.000Z` : null;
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

const labelSelection = `
  COALESCE(assigned_labels.labels, '[]'::jsonb) AS labels
`;

const labelJoin = `
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', label.id,
        'name', label.name,
        'color', label.color
      )
      ORDER BY LOWER(label.name), label.id
    ) AS labels
    FROM card_labels cl
    JOIN labels label ON label.id = cl.label_id AND label.board_id = cl.board_id
    WHERE cl.task_id = t.id AND cl.board_id = t.board_id
  ) assigned_labels ON TRUE
`;

const checklistProgressSelection = `
  COALESCE(checklist_progress.total, 0)::int AS checklist_total,
  COALESCE(checklist_progress.completed, 0)::int AS checklist_completed
`;

const checklistProgressJoin = `
  LEFT JOIN LATERAL (
    SELECT
      COUNT(item.id) AS total,
      COUNT(item.id) FILTER (WHERE item.is_completed) AS completed
    FROM checklists checklist
    LEFT JOIN checklist_items item
      ON item.checklist_id = checklist.id AND item.board_id = checklist.board_id
    WHERE checklist.task_id = t.id AND checklist.board_id = t.board_id
  ) checklist_progress ON TRUE
`;

const commentCountSelection = `
  COALESCE(comment_summary.total, 0)::int AS comment_count
`;

const commentCountJoin = `
  LEFT JOIN LATERAL (
    SELECT COUNT(*) AS total
    FROM comments comment
    WHERE comment.task_id = t.id
      AND comment.board_id = t.board_id
      AND comment.deleted_at IS NULL
  ) comment_summary ON TRUE
`;

const attachmentCountSelection = `
  COALESCE(attachment_summary.total, 0)::int AS attachment_count
`;

const attachmentCountJoin = `
  LEFT JOIN LATERAL (
    SELECT COUNT(*) AS total
    FROM attachments attachment
    WHERE attachment.task_id = t.id
      AND attachment.board_id = t.board_id
      AND attachment.status = 'ready'
  ) attachment_summary ON TRUE
`;

const coverSelection = `
  cover_attachment.provider_key AS cover_provider_key,
  cover_attachment.extension AS cover_extension,
  cover_attachment.resource_type AS cover_resource_type,
  cover_attachment.delivery_type AS cover_delivery_type
`;

const coverJoin = `
  LEFT JOIN attachments AS cover_attachment
    ON cover_attachment.id = t.cover_attachment_id
    AND cover_attachment.task_id = t.id
    AND cover_attachment.board_id = t.board_id
    AND cover_attachment.kind = 'file'
    AND cover_attachment.status = 'ready'
    AND cover_attachment.mime_type LIKE 'image/%'
`;

async function findAllActive(userId, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  // Return all tasks that are not soft-deleted
  const result = await database.query(`
    SELECT t.*, c.name as column_name, s.name as subject_name, s.color as subject_color,
      p.name as priority_name, p.color as priority_color, p.icon as priority_icon,
      ${memberSelection}, ${labelSelection}, ${checklistProgressSelection}, ${commentCountSelection}, ${attachmentCountSelection},
      ${coverSelection}
    FROM tasks t
    LEFT JOIN columns c ON t.column_id = c.id
    LEFT JOIN subjects s ON t.subject_id = s.id
    LEFT JOIN priorities p ON t.priority_id = p.id
    ${memberJoin}
    ${labelJoin}
    ${checklistProgressJoin}
    ${commentCountJoin}
    ${attachmentCountJoin}
    ${coverJoin}
    WHERE t.${scope.column} = $1 AND t.deleted_at IS NULL
    ORDER BY c.position_order ASC, c.id ASC, t.position_order ASC, t.created_at ASC, t.id ASC
  `, [scope.value]);
  return result.rows;
}

async function findArchived(userId, boardId, limit, offset, database = pool) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `SELECT id, name, deleted_at,
       COUNT(*) OVER()::int AS total_count
     FROM tasks
     WHERE ${scope.column} = $1 AND deleted_at IS NOT NULL
     ORDER BY deleted_at DESC, id DESC
     LIMIT $2 OFFSET $3`,
    [scope.value, limit, offset]
  );
  const total = result.rows[0]?.total_count || 0;
  return {
    items: result.rows.map(({ total_count, ...task }) => task),
    pagination: {
      limit,
      offset,
      total,
      has_more: offset + result.rows.length < total
    }
  };
}

async function findById(userId, id, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `SELECT t.*, ${memberSelection}, ${labelSelection}, ${checklistProgressSelection}, ${commentCountSelection}
     FROM tasks t
     ${memberJoin}
     ${labelJoin}
     ${checklistProgressJoin}
     ${commentCountJoin}
     WHERE t.id = $1 AND t.${scope.column} = $2 AND t.deleted_at IS NULL`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function findByIdForUpdate(userId, id, boardId, database) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `SELECT *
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

async function findLabelIds(taskId, boardId, database = pool) {
  const result = await database.query(
    `SELECT label_id
     FROM card_labels
     WHERE task_id = $1 AND board_id = $2
     ORDER BY label_id`,
    [taskId, boardId]
  );
  return result.rows.map((row) => row.label_id);
}

async function replaceMembers(taskId, boardId, assignedBy, memberIds, database) {
  await database.query(
    'DELETE FROM card_members WHERE task_id = $1 AND board_id = $2 AND NOT (user_id = ANY($3::int[]))',
    [taskId, boardId, memberIds]
  );
  if (memberIds.length === 0) return;
  await database.query(
    `INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
     SELECT $1, $2, member_id, $3
     FROM UNNEST($4::int[]) AS member_id ON CONFLICT (task_id, user_id) DO NOTHING`,
    [taskId, boardId, assignedBy, memberIds]
  );
}

async function replaceLabels(taskId, boardId, addedBy, labelIds, database) {
  await database.query(
    'DELETE FROM card_labels WHERE task_id = $1 AND board_id = $2',
    [taskId, boardId]
  );
  if (labelIds.length === 0) return;
  await database.query(
    `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
     SELECT $1, $2, label_id, $3
     FROM UNNEST($4::int[]) AS label_id`,
    [taskId, boardId, addedBy, labelIds]
  );
}

async function create(
  userId,
  data,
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
      [scope.value, data.column_id]
    );
    const description = data.description ?? data.notes ?? '';
    const dueAt = data.due_at !== undefined
      ? data.due_at
      : legacyDueDateToUtc(data.due_date);
    const values = [
      userId,
      data.name,
      data.notes ?? description,
      dueAt ? dueAt.slice(0, 10) : null,
      data.assignee || '',
      data.column_id,
      data.subject_id,
      data.priority_id,
      positionResult.rows[0].next_position,
      description,
      data.start_at ?? null,
      dueAt,
      data.timezone ?? null,
      data.reminder_minutes_before ?? null,
      data.is_completed ? new Date().toISOString() : null,
      data.cover_color ?? null
    ];
    const result = boardId === undefined
      ? await client.query(
        `INSERT INTO tasks (
           user_id, name, notes, due_date, assignee, column_id, subject_id, priority_id,
           position_order, description, start_at, due_at, timezone, reminder_minutes_before,
           completed_at, cover_color
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING *`,
        values
      )
      : await client.query(
        `INSERT INTO tasks (
           user_id, board_id, name, notes, due_date, assignee, column_id, subject_id,
           priority_id, position_order, description, start_at, due_at, timezone,
           reminder_minutes_before, completed_at, cover_color
         )
         VALUES ($1, $17, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING *`,
        [...values, boardId]
      );
    if (boardId !== undefined && data.member_ids !== undefined) {
      await replaceMembers(result.rows[0].id, boardId, userId, data.member_ids, client);
    }
    if (boardId !== undefined && data.label_ids !== undefined) {
      await replaceLabels(result.rows[0].id, boardId, userId, data.label_ids, client);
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
  data,
  boardId,
  database = pool
) {
  const scope = getScope(userId, boardId);
  const hasDescription = data.description !== undefined || data.notes !== undefined;
  const description = data.description ?? data.notes ?? null;
  const hasDueAt = data.due_at !== undefined || data.due_date !== undefined;
  const dueAt = data.due_at !== undefined
    ? data.due_at
    : legacyDueDateToUtc(data.due_date);
  const result = await database.query(
    `UPDATE tasks SET
       name = $1,
       notes = CASE WHEN $8 THEN $9 ELSE notes END,
       description = CASE WHEN $8 THEN $9 ELSE description END,
       due_date = CASE WHEN $10 THEN ($11::timestamptz AT TIME ZONE COALESCE($14, timezone, 'UTC'))::date ELSE due_date END,
       assignee = COALESCE($2, assignee),
       column_id = $3,
       subject_id = $4,
       priority_id = $5,
       start_at = CASE WHEN $12 THEN $13::timestamptz ELSE start_at END,
       due_at = CASE WHEN $10 THEN $11::timestamptz ELSE due_at END,
       timezone = CASE WHEN $15 THEN $14 ELSE timezone END,
       reminder_minutes_before = CASE WHEN $16 THEN $17 ELSE reminder_minutes_before END,
       completed_at = CASE
         WHEN $18 = TRUE AND completed_at IS NULL THEN CURRENT_TIMESTAMP
         WHEN $18 = FALSE THEN NULL
         ELSE completed_at
       END,
       cover_color = CASE WHEN $19 THEN $20 ELSE cover_color END,
       cover_attachment_id = CASE
         WHEN $19 AND $20 IS NOT NULL THEN NULL
         ELSE cover_attachment_id
       END,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = $6 AND ${scope.column} = $7 AND deleted_at IS NULL RETURNING *`,
    [
      data.name,
      data.assignee,
      data.column_id,
      data.subject_id,
      data.priority_id,
      id,
      scope.value,
      hasDescription,
      description,
      hasDueAt,
      dueAt,
      data.start_at !== undefined,
      data.start_at ?? null,
      data.timezone ?? null,
      data.timezone !== undefined,
      data.reminder_minutes_before !== undefined,
      data.reminder_minutes_before ?? null,
      data.is_completed ?? null,
      data.cover_color !== undefined,
      data.cover_color ?? null
    ]
  );
  if (result.rows[0] && boardId !== undefined && data.member_ids !== undefined) {
    await replaceMembers(id, boardId, userId, data.member_ids, database);
  }
  if (result.rows[0] && boardId !== undefined && data.label_ids !== undefined) {
    await replaceLabels(id, boardId, userId, data.label_ids, database);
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

async function softDelete(userId, id, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `UPDATE tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, scope.value]
  );
  return result.rowCount > 0;
}

async function restore(userId, id, boardId, database = pool) {
  const scope = getScope(userId, boardId);
  const result = await database.query(
    `UPDATE tasks
     SET deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NOT NULL
     RETURNING id, name`,
    [id, scope.value]
  );
  return result.rows[0] || null;
}

async function hardDelete(userId, id, boardId, database) {
  const scope = getScope(userId, boardId);
  const client = database || await pool.connect();
  try {
    if (!database) await client.query('BEGIN');
    const task = (await client.query(`SELECT id, board_id FROM tasks
      WHERE id = $1 AND ${scope.column} = $2 AND deleted_at IS NOT NULL FOR UPDATE`, [id, scope.value])).rows[0];
    if (task) {
      if (task.board_id) await assetCleanupRepository.queueCardAssets(client, task.board_id, task.id);
      await client.query('DELETE FROM tasks WHERE id = $1', [task.id]);
    }
    if (!database) await client.query('COMMIT');
    return Boolean(task);
  } catch (error) {
    if (!database) await client.query('ROLLBACK');
    throw error;
  } finally { if (!database) client.release(); }
}

module.exports = {
  async findAssigned(userId, { search, status, offset }, limit) {
    const result = await pool.query(`
      SELECT t.id, t.name, t.board_id, b.name AS board_name, c.name AS column_name,
             t.due_at, t.due_date::text AS due_date, t.completed_at
        FROM card_members cm
        JOIN board_members bm ON bm.board_id = cm.board_id AND bm.user_id = cm.user_id
        JOIN boards b ON b.id = cm.board_id
        JOIN tasks t ON t.id = cm.task_id AND t.board_id = b.id
        JOIN columns c ON c.id = t.column_id
       WHERE cm.user_id = $1 AND NOT b.is_archived AND t.deleted_at IS NULL
         AND ($2 = 'all' OR (t.completed_at IS NOT NULL) = ($2 = 'completed'))
         AND (strpos(lower(t.name), lower($3)) > 0 OR strpos(lower(b.name), lower($3)) > 0)
       ORDER BY COALESCE(t.due_at, t.due_date::timestamp AT TIME ZONE 'UTC') NULLS LAST, t.id
       LIMIT $4 OFFSET $5`, [userId, status, search, limit, offset]);
    return result.rows;
  },
  findAllActive,
  findArchived,
  findById,
  findByIdForUpdate,
  findMemberIds,
  findLabelIds,
  create,
  update,
  reorder,
  softDelete,
  restore,
  hardDelete
};
