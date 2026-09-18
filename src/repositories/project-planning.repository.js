const pool = require('../config/database');

async function listSprints(boardId, database = pool) {
  const result = await database.query(
    `SELECT sprint.id, sprint.board_id, sprint.source_external_id, sprint.name,
       sprint.start_date, sprint.end_date, sprint.report_date, sprint.sprint_type,
       sprint.report_name, sprint.status, sprint.position_order,
       financial.currency AS financial_currency,
       financial.planned_cost::float AS planned_cost,
       financial.actual_cost::float AS actual_cost,
       (financial.actual_cost - financial.planned_cost)::float AS cost_variance,
       financial.amount_paid::float AS amount_paid,
       financial.pending_payments::float AS pending_payments,
       financial.note AS financial_note,
       COUNT(card_sprint.task_id)::int AS card_count,
       sprint.created_at, sprint.updated_at
     FROM project_sprints AS sprint
     LEFT JOIN card_sprints AS card_sprint
       ON card_sprint.sprint_id = sprint.id AND card_sprint.board_id = sprint.board_id
     LEFT JOIN sprint_financials AS financial
       ON financial.sprint_id = sprint.id AND financial.board_id = sprint.board_id
     WHERE sprint.board_id = $1
     GROUP BY sprint.id, financial.sprint_id
     ORDER BY sprint.position_order, sprint.id`,
    [boardId]
  );
  return result.rows;
}

async function findSprint(boardId, sprintId, database = pool) {
  const result = await database.query(
    `SELECT id, board_id, source_external_id, name, start_date, end_date,
       report_date, sprint_type, report_name, status, position_order
     FROM project_sprints
     WHERE board_id = $1 AND id = $2`,
    [boardId, sprintId]
  );
  return result.rows[0] || null;
}

async function findSprintIds(boardId, sprintIds, database = pool) {
  if (sprintIds.length === 0) return [];
  const result = await database.query(
    `SELECT id FROM project_sprints
     WHERE board_id = $1 AND id = ANY($2::bigint[])
     ORDER BY id`,
    [boardId, sprintIds]
  );
  return result.rows.map((row) => String(row.id));
}

async function lockBoard(boardId, database = pool) {
  await database.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [boardId]);
}

async function getNextSprintPosition(boardId, database = pool) {
  const result = await database.query(
    `SELECT COALESCE(MAX(position_order), -1) + 1 AS position
     FROM project_sprints WHERE board_id = $1`,
    [boardId]
  );
  return Number(result.rows[0].position);
}

async function createSprint(boardId, userId, sprint, position, database = pool) {
  const result = await database.query(
    `INSERT INTO project_sprints (
       board_id, name, start_date, end_date, report_date, sprint_type,
       report_name, status, position_order, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      boardId,
      sprint.name,
      sprint.start_date,
      sprint.end_date,
      sprint.report_date,
      sprint.sprint_type,
      sprint.report_name,
      sprint.status,
      position,
      userId
    ]
  );
  return result.rows[0];
}

async function updateSprint(boardId, sprintId, sprint, database = pool) {
  const result = await database.query(
    `UPDATE project_sprints SET
       name = $3,
       start_date = $4,
       end_date = $5,
       report_date = $6,
       sprint_type = $7,
       report_name = $8,
       status = $9,
       updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND id = $2
     RETURNING id`,
    [
      boardId,
      sprintId,
      sprint.name,
      sprint.start_date,
      sprint.end_date,
      sprint.report_date,
      sprint.sprint_type,
      sprint.report_name,
      sprint.status
    ]
  );
  return result.rows[0] || null;
}

async function countSprintCards(boardId, sprintId, database = pool) {
  const result = await database.query(
    `SELECT COUNT(*)::int AS count FROM card_sprints
     WHERE board_id = $1 AND sprint_id = $2`,
    [boardId, sprintId]
  );
  return result.rows[0].count;
}

async function deleteSprint(boardId, sprintId, database = pool) {
  const result = await database.query(
    `DELETE FROM project_sprints
     WHERE board_id = $1 AND id = $2
     RETURNING id`,
    [boardId, sprintId]
  );
  return result.rows[0] || null;
}

async function findTaskPlanning(boardId, taskId, database = pool, forUpdate = false) {
  const result = await database.query(
    `SELECT task.id, task.card_type, task.completed_at,
       deliverable.title, deliverable.is_required, deliverable.classification,
       deliverable.counts_as_deliverable, deliverable.evidence_required,
       deliverable.acceptance_status, deliverable.reviewer_participant_id,
       reviewer.display_name AS reviewer_name, deliverable.reviewed_at,
       deliverable.review_comments
     FROM tasks AS task
     LEFT JOIN card_deliverables AS deliverable
       ON deliverable.task_id = task.id AND deliverable.board_id = task.board_id
     LEFT JOIN project_participants AS reviewer
       ON reviewer.id = deliverable.reviewer_participant_id
       AND reviewer.board_id = deliverable.board_id
     WHERE task.board_id = $1 AND task.id = $2 AND task.deleted_at IS NULL
     ${forUpdate ? 'FOR UPDATE OF task' : ''}`,
    [boardId, taskId]
  );
  if (result.rowCount === 0) return null;
  const sprintResult = await database.query(
    `SELECT sprint.id, sprint.name, sprint.status, sprint.start_date, sprint.end_date
     FROM card_sprints AS card_sprint
     JOIN project_sprints AS sprint
       ON sprint.id = card_sprint.sprint_id AND sprint.board_id = card_sprint.board_id
     WHERE card_sprint.board_id = $1 AND card_sprint.task_id = $2
     ORDER BY sprint.position_order, sprint.id`,
    [boardId, taskId]
  );
  const row = result.rows[0];
  const hasDeliverable = row.classification !== null;
  return {
    task_id: row.id,
    card_type: row.card_type,
    completed_at: row.completed_at,
    sprints: sprintResult.rows,
    deliverable: hasDeliverable ? {
      title: row.title,
      is_required: row.is_required,
      classification: row.classification,
      counts_as_deliverable: row.counts_as_deliverable,
      evidence_required: row.evidence_required,
      acceptance_status: row.acceptance_status,
      reviewer_participant_id: row.reviewer_participant_id,
      reviewer_name: row.reviewer_name,
      reviewed_at: row.reviewed_at,
      review_comments: row.review_comments
    } : null
  };
}

async function updateCardType(boardId, taskId, cardType, database = pool) {
  await database.query(
    `UPDATE tasks SET card_type = $3, updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND id = $2`,
    [boardId, taskId, cardType]
  );
}

async function replaceCardSprints(boardId, taskId, sprintIds, database = pool) {
  await database.query(
    'DELETE FROM card_sprints WHERE board_id = $1 AND task_id = $2',
    [boardId, taskId]
  );
  if (sprintIds.length === 0) return;
  await database.query(
    `INSERT INTO card_sprints (board_id, task_id, sprint_id)
     SELECT $1, $2, sprint_id
     FROM UNNEST($3::bigint[]) AS sprint_id`,
    [boardId, taskId, sprintIds]
  );
}

async function upsertDeliverable(boardId, taskId, userId, deliverable, database = pool) {
  const result = await database.query(
    `INSERT INTO card_deliverables (
       board_id, task_id, title, is_required, classification,
       counts_as_deliverable, evidence_required, acceptance_status,
       reviewer_participant_id, reviewed_at, review_comments, updated_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)
     ON CONFLICT (task_id) DO UPDATE SET
       title = EXCLUDED.title,
       is_required = EXCLUDED.is_required,
       classification = EXCLUDED.classification,
       counts_as_deliverable = EXCLUDED.counts_as_deliverable,
       evidence_required = EXCLUDED.evidence_required,
       acceptance_status = EXCLUDED.acceptance_status,
       reviewer_participant_id = EXCLUDED.reviewer_participant_id,
       reviewed_at = EXCLUDED.reviewed_at,
       review_comments = EXCLUDED.review_comments,
       updated_by = EXCLUDED.updated_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING task_id`,
    [
      boardId,
      taskId,
      deliverable.title,
      deliverable.is_required,
      deliverable.classification,
      deliverable.counts_as_deliverable,
      JSON.stringify(deliverable.evidence_required),
      deliverable.acceptance_status,
      deliverable.reviewer_participant_id,
      deliverable.reviewed_at,
      deliverable.review_comments,
      userId
    ]
  );
  return result.rows[0];
}

async function deleteDeliverable(boardId, taskId, database = pool) {
  await database.query(
    'DELETE FROM card_deliverables WHERE board_id = $1 AND task_id = $2',
    [boardId, taskId]
  );
}

module.exports = {
  listSprints,
  findSprint,
  findSprintIds,
  lockBoard,
  getNextSprintPosition,
  createSprint,
  updateSprint,
  countSprintCards,
  deleteSprint,
  findTaskPlanning,
  updateCardType,
  replaceCardSprints,
  upsertDeliverable,
  deleteDeliverable
};
