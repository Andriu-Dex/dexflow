const pool = require('../config/database');
const { placeId } = require('../utils/order');

async function list(boardId, taskId, database = pool) {
  const checklistsResult = await database.query(
    `SELECT checklist.id, checklist.board_id, checklist.task_id, checklist.title,
       checklist.position_order, checklist.created_at, checklist.updated_at
     FROM checklists AS checklist
     JOIN tasks AS task
       ON task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     WHERE checklist.board_id = $1 AND checklist.task_id = $2
     ORDER BY checklist.position_order ASC, checklist.id ASC`,
    [boardId, taskId]
  );

  if (checklistsResult.rows.length === 0) return [];
  const checklistIds = checklistsResult.rows.map((checklist) => checklist.id);
  const itemsResult = await database.query(
    `SELECT item.id, item.checklist_id, item.board_id, item.title, item.is_completed,
       item.position_order, item.assignee_id, item.due_at, item.created_at, item.updated_at,
       assigned_user.name AS assignee_name,
       assigned_user.email AS assignee_email,
       assigned_user.avatar_url AS assignee_avatar_url
     FROM checklist_items AS item
     LEFT JOIN users AS assigned_user ON assigned_user.id = item.assignee_id
     WHERE item.board_id = $1 AND item.checklist_id = ANY($2::int[])
     ORDER BY item.checklist_id ASC, item.position_order ASC, item.id ASC`,
    [boardId, checklistIds]
  );
  const itemsByChecklist = new Map();
  for (const item of itemsResult.rows) {
    const items = itemsByChecklist.get(item.checklist_id) || [];
    items.push(item);
    itemsByChecklist.set(item.checklist_id, items);
  }
  return checklistsResult.rows.map((checklist) => ({
    ...checklist,
    items: itemsByChecklist.get(checklist.id) || []
  }));
}

async function createChecklist(boardId, taskId, title, createdBy, database) {
  await database.query(
    "SELECT pg_advisory_xact_lock(hashtext('checklist_order_task'), $1)",
    [taskId]
  );
  const result = await database.query(
    `INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
     SELECT $1, task.id, $3,
       COALESCE((
         SELECT MAX(position_order) + 1 FROM checklists WHERE task_id = task.id
       ), 0),
       $4
     FROM tasks AS task
     WHERE task.id = $2 AND task.board_id = $1 AND task.deleted_at IS NULL
     RETURNING *`,
    [boardId, taskId, title, createdBy]
  );
  return result.rows[0] || null;
}

async function findChecklistForUpdate(boardId, taskId, checklistId, database) {
  const result = await database.query(
    `SELECT checklist.*
     FROM checklists AS checklist
     JOIN tasks AS task
       ON task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     WHERE checklist.id = $1 AND checklist.task_id = $2 AND checklist.board_id = $3
     FOR UPDATE OF checklist`,
    [checklistId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function updateChecklist(boardId, taskId, checklistId, title, database) {
  const result = await database.query(
    `UPDATE checklists AS checklist
     SET title = $1, updated_at = CURRENT_TIMESTAMP
     FROM tasks AS task
     WHERE checklist.id = $2
       AND checklist.task_id = $3
       AND checklist.board_id = $4
       AND task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     RETURNING checklist.*`,
    [title, checklistId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function deleteChecklist(boardId, taskId, checklistId, database) {
  const result = await database.query(
    `DELETE FROM checklists AS checklist
     USING tasks AS task
     WHERE checklist.id = $1
       AND checklist.task_id = $2
       AND checklist.board_id = $3
       AND task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     RETURNING checklist.id`,
    [checklistId, taskId, boardId]
  );
  return result.rowCount > 0;
}

async function reorderChecklist(boardId, taskId, checklistId, positionOrder, database) {
  await database.query(
    "SELECT pg_advisory_xact_lock(hashtext('checklist_order_task'), $1)",
    [taskId]
  );
  const result = await database.query(
    `SELECT checklist.id
     FROM checklists AS checklist
     JOIN tasks AS task
       ON task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     WHERE checklist.board_id = $1 AND checklist.task_id = $2
     ORDER BY checklist.position_order ASC, checklist.id ASC
     FOR UPDATE OF checklist`,
    [boardId, taskId]
  );
  const ids = result.rows.map((row) => row.id);
  if (!ids.includes(checklistId)) return null;
  const orderedIds = placeId(ids, checklistId, positionOrder);
  for (const [position, id] of orderedIds.entries()) {
    await database.query(
      `UPDATE checklists
       SET position_order = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND board_id = $3 AND task_id = $4`,
      [position, id, boardId, taskId]
    );
  }
  return findChecklistForUpdate(boardId, taskId, checklistId, database);
}

async function createItem(boardId, taskId, checklistId, data, createdBy, database) {
  await database.query(
    "SELECT pg_advisory_xact_lock(hashtext('checklist_item_order'), $1)",
    [checklistId]
  );
  const result = await database.query(
    `INSERT INTO checklist_items (
       checklist_id, board_id, title, position_order, assignee_id, due_at, created_by
     )
     SELECT checklist.id, checklist.board_id, $4,
       COALESCE((
         SELECT MAX(position_order) + 1
         FROM checklist_items
         WHERE checklist_id = checklist.id
       ), 0),
       $5, $6, $7
     FROM checklists AS checklist
     JOIN tasks AS task
       ON task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     WHERE checklist.id = $3 AND checklist.task_id = $2 AND checklist.board_id = $1
     RETURNING *`,
    [boardId, taskId, checklistId, data.title, data.assignee_id ?? null, data.due_at ?? null, createdBy]
  );
  return result.rows[0] || null;
}

async function findItemForUpdate(boardId, taskId, checklistId, itemId, database) {
  const result = await database.query(
    `SELECT item.*, task.column_id
     FROM checklist_items AS item
     JOIN checklists AS checklist
       ON checklist.id = item.checklist_id AND checklist.board_id = item.board_id
     JOIN tasks AS task
       ON task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     WHERE item.id = $1
       AND item.checklist_id = $2
       AND checklist.task_id = $3
       AND item.board_id = $4
     FOR UPDATE OF item`,
    [itemId, checklistId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function updateItem(boardId, taskId, checklistId, itemId, data, database) {
  const result = await database.query(
    `UPDATE checklist_items AS item
     SET title = CASE WHEN $1 THEN $2 ELSE item.title END,
       is_completed = CASE WHEN $3 THEN $4 ELSE item.is_completed END,
       assignee_id = CASE WHEN $5 THEN $6 ELSE item.assignee_id END,
       due_at = CASE WHEN $7 THEN $8::timestamptz ELSE item.due_at END,
       updated_at = CURRENT_TIMESTAMP
     FROM checklists AS checklist, tasks AS task
     WHERE item.id = $9
       AND item.checklist_id = $10
       AND item.board_id = $11
       AND checklist.id = item.checklist_id
       AND checklist.board_id = item.board_id
       AND checklist.task_id = $12
       AND task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     RETURNING item.*`,
    [
      data.title !== undefined,
      data.title ?? null,
      data.is_completed !== undefined,
      data.is_completed ?? false,
      data.assignee_id !== undefined,
      data.assignee_id ?? null,
      data.due_at !== undefined,
      data.due_at ?? null,
      itemId,
      checklistId,
      boardId,
      taskId
    ]
  );
  return result.rows[0] || null;
}

async function deleteItem(boardId, taskId, checklistId, itemId, database) {
  const result = await database.query(
    `DELETE FROM checklist_items AS item
     USING checklists AS checklist, tasks AS task
     WHERE item.id = $1
       AND item.checklist_id = $2
       AND item.board_id = $3
       AND checklist.id = item.checklist_id
       AND checklist.board_id = item.board_id
       AND checklist.task_id = $4
       AND task.id = checklist.task_id
       AND task.board_id = checklist.board_id
       AND task.deleted_at IS NULL
     RETURNING item.id`,
    [itemId, checklistId, boardId, taskId]
  );
  return result.rowCount > 0;
}

async function reorderItem(boardId, taskId, checklistId, itemId, positionOrder, database) {
  await database.query(
    "SELECT pg_advisory_xact_lock(hashtext('checklist_item_order'), $1)",
    [checklistId]
  );
  const checklist = await findChecklistForUpdate(boardId, taskId, checklistId, database);
  if (!checklist) return null;
  const result = await database.query(
    `SELECT id
     FROM checklist_items
     WHERE checklist_id = $1 AND board_id = $2
     ORDER BY position_order ASC, id ASC
     FOR UPDATE`,
    [checklistId, boardId]
  );
  const ids = result.rows.map((row) => row.id);
  if (!ids.includes(itemId)) return null;
  const orderedIds = placeId(ids, itemId, positionOrder);
  for (const [position, id] of orderedIds.entries()) {
    await database.query(
      `UPDATE checklist_items
       SET position_order = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND checklist_id = $3 AND board_id = $4`,
      [position, id, checklistId, boardId]
    );
  }
  return findItemForUpdate(boardId, taskId, checklistId, itemId, database);
}

async function clearMemberAssignments(boardId, userId, database = pool) {
  await database.query(
    `UPDATE checklist_items
     SET assignee_id = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND assignee_id = $2`,
    [boardId, userId]
  );
}

module.exports = {
  list,
  createChecklist,
  findChecklistForUpdate,
  updateChecklist,
  deleteChecklist,
  reorderChecklist,
  createItem,
  findItemForUpdate,
  updateItem,
  deleteItem,
  reorderItem,
  clearMemberAssignments
};
