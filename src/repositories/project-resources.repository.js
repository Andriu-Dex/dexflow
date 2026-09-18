const pool = require('../config/database');

async function listResources(boardId, database = pool) {
  const result = await database.query(
    `SELECT resource.id, resource.board_id, resource.source_external_id, resource.name,
       resource.resource_type, resource.cost_model, resource.is_critical,
       COUNT(card_resource.task_id)::int AS card_count,
       resource.created_at, resource.updated_at
     FROM project_resources AS resource
     LEFT JOIN card_resources AS card_resource
       ON card_resource.resource_id = resource.id AND card_resource.board_id = resource.board_id
     WHERE resource.board_id = $1
     GROUP BY resource.id
     ORDER BY LOWER(resource.name), resource.id`,
    [boardId]
  );
  return result.rows;
}

async function findResource(boardId, resourceId, database = pool) {
  const result = await database.query(
    `SELECT id, board_id, source_external_id, name, resource_type, cost_model, is_critical
     FROM project_resources WHERE board_id = $1 AND id = $2`,
    [boardId, resourceId]
  );
  return result.rows[0] || null;
}

async function createResource(boardId, userId, resource, database = pool) {
  const result = await database.query(
    `INSERT INTO project_resources (
       board_id, name, resource_type, cost_model, is_critical, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [boardId, resource.name, resource.resource_type, resource.cost_model, resource.is_critical, userId]
  );
  return result.rows[0];
}

async function updateResource(boardId, resourceId, resource, database = pool) {
  const result = await database.query(
    `UPDATE project_resources SET
       name = $3, resource_type = $4, cost_model = $5, is_critical = $6,
       updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND id = $2
     RETURNING id`,
    [boardId, resourceId, resource.name, resource.resource_type, resource.cost_model, resource.is_critical]
  );
  return result.rows[0] || null;
}

async function countCards(boardId, resourceId, database = pool) {
  const result = await database.query(
    `SELECT COUNT(*)::int AS count FROM card_resources
     WHERE board_id = $1 AND resource_id = $2`,
    [boardId, resourceId]
  );
  return result.rows[0].count;
}

async function deleteResource(boardId, resourceId, database = pool) {
  const result = await database.query(
    'DELETE FROM project_resources WHERE board_id = $1 AND id = $2 RETURNING id',
    [boardId, resourceId]
  );
  return result.rows[0] || null;
}

async function findTask(boardId, taskId, database = pool, forUpdate = false) {
  const result = await database.query(
    `SELECT id, deleted_at FROM tasks
     WHERE board_id = $1 AND id = $2
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [boardId, taskId]
  );
  return result.rows[0] || null;
}

async function findResourceIds(boardId, resourceIds, database = pool) {
  if (resourceIds.length === 0) return [];
  const result = await database.query(
    `SELECT id FROM project_resources
     WHERE board_id = $1 AND id = ANY($2::bigint[])
     ORDER BY id`,
    [boardId, resourceIds]
  );
  return result.rows.map((row) => Number(row.id));
}

async function listCardResources(boardId, taskId, database = pool) {
  const result = await database.query(
    `SELECT resource.id, resource.name, resource.resource_type,
       resource.cost_model, resource.is_critical
     FROM card_resources AS assignment
     JOIN project_resources AS resource
       ON resource.id = assignment.resource_id AND resource.board_id = assignment.board_id
     WHERE assignment.board_id = $1 AND assignment.task_id = $2
     ORDER BY LOWER(resource.name), resource.id`,
    [boardId, taskId]
  );
  return result.rows;
}

async function replaceCardResources(boardId, taskId, resourceIds, userId, database = pool) {
  await database.query(
    'DELETE FROM card_resources WHERE board_id = $1 AND task_id = $2',
    [boardId, taskId]
  );
  if (resourceIds.length === 0) return;
  await database.query(
    `INSERT INTO card_resources (board_id, task_id, resource_id, assigned_by)
     SELECT $1, $2, resource_id, $3 FROM UNNEST($4::bigint[]) AS resource_id`,
    [boardId, taskId, userId, resourceIds]
  );
}

module.exports = {
  listResources,
  findResource,
  createResource,
  updateResource,
  countCards,
  deleteResource,
  findTask,
  findResourceIds,
  listCardResources,
  replaceCardResources
};
