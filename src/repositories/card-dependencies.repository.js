const pool = require('../config/database');

async function findTask(boardId, taskId, database = pool, forUpdate = false) {
  const result = await database.query(
    `SELECT id, name, deleted_at
     FROM tasks
     WHERE board_id = $1 AND id = $2
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [boardId, taskId]
  );
  return result.rows[0] || null;
}

async function listDependencies(boardId, taskId, database = pool) {
  const result = await database.query(
    `SELECT dependency.predecessor_task_id, predecessor.name AS predecessor_name,
       dependency.successor_task_id, successor.name AS successor_name,
       dependency.dependency_type
     FROM card_dependencies AS dependency
     JOIN tasks AS predecessor
       ON predecessor.id = dependency.predecessor_task_id
       AND predecessor.board_id = dependency.board_id
     JOIN tasks AS successor
       ON successor.id = dependency.successor_task_id
       AND successor.board_id = dependency.board_id
     WHERE dependency.board_id = $1
       AND (dependency.predecessor_task_id = $2 OR dependency.successor_task_id = $2)
     ORDER BY
       CASE WHEN dependency.successor_task_id = $2 THEN 0 ELSE 1 END,
       LOWER(predecessor.name), dependency.predecessor_task_id,
       LOWER(successor.name), dependency.successor_task_id`,
    [boardId, taskId]
  );
  return {
    predecessors: result.rows.filter((row) => Number(row.successor_task_id) === Number(taskId)),
    successors: result.rows.filter((row) => Number(row.predecessor_task_id) === Number(taskId))
  };
}

async function findActiveTaskIds(boardId, taskIds, database = pool) {
  if (taskIds.length === 0) return [];
  const result = await database.query(
    `SELECT id FROM tasks
     WHERE board_id = $1 AND id = ANY($2::int[]) AND deleted_at IS NULL
     ORDER BY id`,
    [boardId, taskIds]
  );
  return result.rows.map((row) => Number(row.id));
}

async function findCycleTargets(boardId, successorTaskId, predecessorTaskIds, database = pool) {
  if (predecessorTaskIds.length === 0) return [];
  const result = await database.query(
    `WITH RECURSIVE reachable(task_id) AS (
       SELECT dependency.successor_task_id
       FROM card_dependencies AS dependency
       WHERE dependency.board_id = $1
         AND dependency.predecessor_task_id = $2
         AND dependency.successor_task_id <> $2
       UNION
       SELECT dependency.successor_task_id
       FROM card_dependencies AS dependency
       JOIN reachable ON reachable.task_id = dependency.predecessor_task_id
       WHERE dependency.board_id = $1
         AND dependency.successor_task_id <> $2
     )
     SELECT task_id FROM reachable WHERE task_id = ANY($3::int[]) ORDER BY task_id`,
    [boardId, successorTaskId, predecessorTaskIds]
  );
  return result.rows.map((row) => Number(row.task_id));
}

async function replacePredecessors(boardId, taskId, dependencies, userId, database = pool) {
  await database.query(
    'DELETE FROM card_dependencies WHERE board_id = $1 AND successor_task_id = $2',
    [boardId, taskId]
  );
  if (dependencies.length === 0) return;
  await database.query(
    `INSERT INTO card_dependencies (
       board_id, predecessor_task_id, successor_task_id, dependency_type, created_by
     )
     SELECT $1, predecessor_task_id, $2, dependency_type, $3
     FROM JSONB_TO_RECORDSET($4::jsonb)
       AS input(predecessor_task_id int, dependency_type varchar(30))`,
    [boardId, taskId, userId, JSON.stringify(dependencies)]
  );
}

module.exports = {
  findTask,
  listDependencies,
  findActiveTaskIds,
  findCycleTargets,
  replacePredecessors
};
