const pool = require('../config/database');
const selection = (alias) => `${alias}.currency, ${alias}.planned_cost::float, ${alias}.actual_cost::float,
  (${alias}.actual_cost - ${alias}.planned_cost)::float AS cost_variance`;

async function findCard(boardId, taskId, database = pool, forUpdate = false) {
  const result = await database.query(
    `SELECT id, deleted_at FROM tasks WHERE board_id = $1 AND id = $2 ${forUpdate ? 'FOR UPDATE' : ''}`,
    [boardId, taskId]
  );
  return result.rows[0] || null;
}
async function findSprint(boardId, sprintId, database = pool) {
  const result = await database.query('SELECT id FROM project_sprints WHERE board_id = $1 AND id = $2', [boardId, sprintId]);
  return result.rows[0] || null;
}
async function getCardFinancial(boardId, taskId, database = pool) {
  const result = await database.query(
    `SELECT ${selection('financial')}, financial.payment_status
     FROM card_financials AS financial WHERE financial.board_id = $1 AND financial.task_id = $2`,
    [boardId, taskId]
  );
  return result.rows[0] || null;
}
async function upsertCardFinancial(boardId, taskId, userId, input, database = pool) {
  await database.query(
    `INSERT INTO card_financials (board_id, task_id, currency, planned_cost, actual_cost, payment_status, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (task_id) DO UPDATE SET currency = EXCLUDED.currency,
       planned_cost = EXCLUDED.planned_cost, actual_cost = EXCLUDED.actual_cost,
       payment_status = EXCLUDED.payment_status, updated_by = EXCLUDED.updated_by,
       updated_at = CURRENT_TIMESTAMP`,
    [boardId, taskId, input.currency, input.planned_cost, input.actual_cost, input.payment_status, userId]
  );
}
async function getSprintFinancial(boardId, sprintId, database = pool) {
  const result = await database.query(
    `SELECT ${selection('financial')}, financial.amount_paid::float, financial.pending_payments::float, financial.note
     FROM sprint_financials AS financial WHERE financial.board_id = $1 AND financial.sprint_id = $2`,
    [boardId, sprintId]
  );
  return result.rows[0] || null;
}
async function upsertSprintFinancial(boardId, sprintId, userId, input, database = pool) {
  await database.query(
    `INSERT INTO sprint_financials (
       board_id, sprint_id, currency, planned_cost, actual_cost, amount_paid, pending_payments, note, updated_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (sprint_id) DO UPDATE SET currency=EXCLUDED.currency, planned_cost=EXCLUDED.planned_cost,
       actual_cost=EXCLUDED.actual_cost, amount_paid=EXCLUDED.amount_paid,
       pending_payments=EXCLUDED.pending_payments, note=EXCLUDED.note,
       updated_by=EXCLUDED.updated_by, updated_at=CURRENT_TIMESTAMP`,
    [boardId, sprintId, input.currency, input.planned_cost, input.actual_cost, input.amount_paid, input.pending_payments, input.note, userId]
  );
}
module.exports = { findCard, findSprint, getCardFinancial, upsertCardFinancial, getSprintFinancial, upsertSprintFinancial };
