const pool = require('../config/database');
const tasksRepository = require('./tasks.repository');
const { placeId } = require('../utils/order');

async function lockBoardOrdering(boardIds, database) {
  const orderedBoardIds = [...new Set(boardIds)].sort((left, right) => left - right);
  for (const boardId of orderedBoardIds) {
    await database.query(
      "SELECT pg_advisory_xact_lock(hashtext('tasks_order_board'), $1)",
      [boardId]
    );
  }
}

async function findSourceCard(sourceBoardId, taskId, destinationBoardId, database) {
  const result = await database.query(
    `SELECT task.*,
       destination_subject.id AS destination_subject_id,
       destination_priority.id AS destination_priority_id
     FROM tasks AS task
     LEFT JOIN subjects AS source_subject
       ON source_subject.id = task.subject_id AND source_subject.board_id = task.board_id
     LEFT JOIN LATERAL (
       SELECT id
       FROM subjects
       WHERE board_id = $3 AND LOWER(name) = LOWER(source_subject.name)
       ORDER BY id ASC
       LIMIT 1
     ) AS destination_subject ON TRUE
     LEFT JOIN priorities AS source_priority
       ON source_priority.id = task.priority_id AND source_priority.board_id = task.board_id
     LEFT JOIN LATERAL (
       SELECT id
       FROM priorities
       WHERE board_id = $3 AND LOWER(name) = LOWER(source_priority.name)
       ORDER BY id ASC
       LIMIT 1
     ) AS destination_priority ON TRUE
     WHERE task.id = $1
       AND task.board_id = $2
       AND task.deleted_at IS NULL
     FOR UPDATE OF task`,
    [taskId, sourceBoardId, destinationBoardId]
  );
  return result.rows[0] || null;
}

async function destinationColumnExists(destinationBoardId, destinationColumnId, database) {
  const result = await database.query(
    `SELECT id
     FROM columns
     WHERE id = $1 AND board_id = $2
     FOR SHARE`,
    [destinationColumnId, destinationBoardId]
  );
  return result.rowCount > 0;
}

async function copyMembers(sourceBoardId, sourceTaskId, destinationBoardId, taskId, actorId, database) {
  await database.query(
    `INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
     SELECT $1, $2, source_member.user_id, $3
     FROM card_members AS source_member
     JOIN board_members AS destination_member
       ON destination_member.board_id = $2
       AND destination_member.user_id = source_member.user_id
     WHERE source_member.task_id = $4 AND source_member.board_id = $5
     ON CONFLICT (task_id, user_id) DO NOTHING`,
    [taskId, destinationBoardId, actorId, sourceTaskId, sourceBoardId]
  );
}

async function copyLabels(sourceBoardId, sourceTaskId, destinationBoardId, taskId, actorId, database) {
  await database.query(
    `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
     SELECT $1, $2, destination_label.id, $3
     FROM card_labels AS source_card_label
     JOIN labels AS source_label
       ON source_label.id = source_card_label.label_id
       AND source_label.board_id = source_card_label.board_id
     JOIN labels AS destination_label
       ON destination_label.board_id = $2
       AND LOWER(destination_label.name) = LOWER(source_label.name)
     WHERE source_card_label.task_id = $4 AND source_card_label.board_id = $5
     ON CONFLICT (task_id, label_id) DO NOTHING`,
    [taskId, destinationBoardId, actorId, sourceTaskId, sourceBoardId]
  );
}

async function copyChecklists(sourceBoardId, sourceTaskId, destinationBoardId, taskId, actorId, database) {
  const checklists = await database.query(
    `SELECT id, title, position_order
     FROM checklists
     WHERE board_id = $1 AND task_id = $2
     ORDER BY position_order ASC, id ASC`,
    [sourceBoardId, sourceTaskId]
  );

  for (const checklist of checklists.rows) {
    const inserted = await database.query(
      `INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [destinationBoardId, taskId, checklist.title, checklist.position_order, actorId]
    );
    await database.query(
      `INSERT INTO checklist_items (
         checklist_id, board_id, title, is_completed, position_order,
         assignee_id, due_at, created_by
       )
       SELECT
         $1,
         $2,
         source_item.title,
         source_item.is_completed,
         source_item.position_order,
         destination_member.user_id,
         source_item.due_at,
         $3
       FROM checklist_items AS source_item
       LEFT JOIN board_members AS destination_member
         ON destination_member.board_id = $2
         AND destination_member.user_id = source_item.assignee_id
       WHERE source_item.checklist_id = $4 AND source_item.board_id = $5
       ORDER BY source_item.position_order ASC, source_item.id ASC`,
      [inserted.rows[0].id, destinationBoardId, actorId, checklist.id, sourceBoardId]
    );
  }
}

async function copySameBoardProjectData(boardId, sourceTaskId, taskId, actorId, database) {
  await database.query(
    `INSERT INTO custom_field_values (board_id, task_id, field_id, value, updated_by)
     SELECT board_id, $2, field_id, value, $3
     FROM custom_field_values
     WHERE board_id = $1 AND task_id = $4`,
    [boardId, taskId, actorId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_project_participants (board_id, task_id, participant_id, responsibility)
     SELECT board_id, $2, participant_id, responsibility
     FROM card_project_participants
     WHERE board_id = $1 AND task_id = $3`,
    [boardId, taskId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_sprints (board_id, task_id, sprint_id)
     SELECT board_id, $2, sprint_id
     FROM card_sprints
     WHERE board_id = $1 AND task_id = $3`,
    [boardId, taskId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_deliverables (
       board_id, task_id, title, is_required, classification,
       counts_as_deliverable, evidence_required, acceptance_status,
       reviewer_participant_id, reviewed_at, review_comments, updated_by
     )
     SELECT board_id, $2, title, is_required, classification,
       counts_as_deliverable, evidence_required, acceptance_status,
       reviewer_participant_id, reviewed_at, review_comments, $3
     FROM card_deliverables
     WHERE board_id = $1 AND task_id = $4`,
    [boardId, taskId, actorId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_dependencies (
       board_id, predecessor_task_id, successor_task_id, dependency_type, created_by
     )
     SELECT board_id, predecessor_task_id, $2, dependency_type, $3
     FROM card_dependencies
     WHERE board_id = $1 AND successor_task_id = $4`,
    [boardId, taskId, actorId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_resources (board_id, task_id, resource_id, assigned_by)
     SELECT board_id, $2, resource_id, $3
     FROM card_resources
     WHERE board_id = $1 AND task_id = $4`,
    [boardId, taskId, actorId, sourceTaskId]
  );
  await database.query(
    `INSERT INTO card_financials (
       board_id, task_id, currency, planned_cost, actual_cost, payment_status, updated_by
     )
     SELECT board_id, $2, currency, planned_cost, actual_cost, payment_status, $3
     FROM card_financials WHERE board_id = $1 AND task_id = $4`,
    [boardId, taskId, actorId, sourceTaskId]
  );
}

async function copyCard({
  actorId,
  sourceBoardId,
  taskId,
  destinationBoardId,
  destinationColumnId,
  name,
  appendCopySuffix = false
}, database = pool) {
  await lockBoardOrdering([sourceBoardId, destinationBoardId], database);
  const source = await findSourceCard(sourceBoardId, taskId, destinationBoardId, database);
  if (!source) return null;
  if (!await destinationColumnExists(destinationBoardId, destinationColumnId, database)) return null;

  const positionResult = await database.query(
    `SELECT COALESCE(MAX(position_order), -1) + 1 AS next_position
     FROM tasks
     WHERE board_id = $1 AND column_id = $2 AND deleted_at IS NULL`,
    [destinationBoardId, destinationColumnId]
  );
  const sameBoard = sourceBoardId === destinationBoardId;
  const destinationName = name
    || (appendCopySuffix ? `${source.name.slice(0, 247)} (copia)` : source.name);
  const inserted = await database.query(
    `INSERT INTO tasks (
       user_id, board_id, name, notes, due_date, assignee, column_id, subject_id,
       priority_id, position_order, description, start_at, due_at, timezone,
       reminder_minutes_before, completed_at, cover_color, address_text, location_name,
       place_id, latitude, longitude, location_updated_at, card_type
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8,
       $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24
     )
     RETURNING id`,
    [
      actorId,
      destinationBoardId,
      destinationName,
      source.notes,
      source.due_date,
      source.assignee,
      destinationColumnId,
      sameBoard ? source.subject_id : source.destination_subject_id,
      sameBoard ? source.priority_id : source.destination_priority_id,
      positionResult.rows[0].next_position,
      source.description,
      source.start_at,
      source.due_at,
      source.timezone,
      source.reminder_minutes_before,
      source.completed_at,
      source.cover_color,
      source.address_text,
      source.location_name,
      source.place_id,
      source.latitude,
      source.longitude,
      source.location_updated_at,
      source.card_type
    ]
  );
  const copiedTaskId = inserted.rows[0].id;
  await copyMembers(
    sourceBoardId,
    taskId,
    destinationBoardId,
    copiedTaskId,
    actorId,
    database
  );
  await copyLabels(
    sourceBoardId,
    taskId,
    destinationBoardId,
    copiedTaskId,
    actorId,
    database
  );
  await copyChecklists(
    sourceBoardId,
    taskId,
    destinationBoardId,
    copiedTaskId,
    actorId,
    database
  );
  if (sameBoard) {
    await copySameBoardProjectData(sourceBoardId, taskId, copiedTaskId, actorId, database);
  }
  return tasksRepository.findById(actorId, copiedTaskId, destinationBoardId, database);
}

async function moveWithinBoard(actorId, boardId, taskId, destinationColumnId, database = pool) {
  await lockBoardOrdering([boardId], database);
  if (!await destinationColumnExists(boardId, destinationColumnId, database)) return null;
  const sourceResult = await database.query(
    `SELECT id, column_id
     FROM tasks
     WHERE id = $1 AND board_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [taskId, boardId]
  );
  if (sourceResult.rowCount === 0) return null;

  const sourceColumnId = sourceResult.rows[0].column_id;
  const columnIds = [...new Set([sourceColumnId, destinationColumnId])].sort((left, right) => left - right);
  const tasksResult = await database.query(
    `SELECT id, column_id
     FROM tasks
     WHERE board_id = $1
       AND column_id = ANY($2::int[])
       AND deleted_at IS NULL
     ORDER BY column_id ASC, position_order ASC, created_at ASC, id ASC
     FOR UPDATE`,
    [boardId, columnIds]
  );

  const sourceTaskIds = tasksResult.rows
    .filter((task) => task.column_id === sourceColumnId && task.id !== taskId)
    .map((task) => task.id);
  const destinationTaskIds = sourceColumnId === destinationColumnId
    ? sourceTaskIds
    : tasksResult.rows
      .filter((task) => task.column_id === destinationColumnId && task.id !== taskId)
      .map((task) => task.id);

  async function updatePositions(columnId, taskIds) {
    for (const [position, id] of taskIds.entries()) {
      await database.query(
        `UPDATE tasks
         SET column_id = $1, position_order = $2, updated_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND board_id = $4 AND deleted_at IS NULL`,
        [columnId, position, id, boardId]
      );
    }
  }

  if (sourceColumnId !== destinationColumnId) {
    await updatePositions(sourceColumnId, sourceTaskIds);
  }
  await updatePositions(
    destinationColumnId,
    placeId(destinationTaskIds, taskId, destinationTaskIds.length)
  );
  return tasksRepository.findById(actorId, taskId, boardId, database);
}

async function archiveSource(sourceBoardId, taskId, database = pool) {
  const result = await database.query(
    `UPDATE tasks
     SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND board_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [taskId, sourceBoardId]
  );
  return result.rowCount > 0;
}

module.exports = {
  copyCard,
  moveWithinBoard,
  archiveSource
};
