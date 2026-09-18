const pool = require('../config/database');
const activities = require('../repositories/activities.repository');
const repository = require('../repositories/project-financials.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { NotFoundError } = require('../errors/AppError');
async function transaction(operation) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
async function getCardFinancial(userId, boardId, taskId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const task = await repository.findCard(boardId, taskId);
  if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
  return { financial: await repository.getCardFinancial(boardId, taskId), can_edit: ['owner','admin','member'].includes(board.role) && !board.is_archived };
}
async function updateCardFinancial(userId, boardId, taskId, input) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.WRITE);
  return transaction(async (client) => {
    const task = await repository.findCard(boardId, taskId, client, true);
    if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
    await repository.upsertCardFinancial(boardId, taskId, userId, input, client);
    await activities.create({ boardId, taskId, actorId: userId, action: 'card.financial_updated', metadata: { fields: ['currency','planned_cost','actual_cost','payment_status'] } }, client);
    return { financial: await repository.getCardFinancial(boardId, taskId, client), can_edit: true };
  });
}
async function getSprintFinancial(userId, boardId, sprintId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  if (!await repository.findSprint(boardId, sprintId)) throw new NotFoundError('Sprint no encontrado.');
  return { financial: await repository.getSprintFinancial(boardId, sprintId), can_edit: ['owner','admin'].includes(board.role) && !board.is_archived };
}
async function updateSprintFinancial(userId, boardId, sprintId, input) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return transaction(async (client) => {
    if (!await repository.findSprint(boardId, sprintId, client)) throw new NotFoundError('Sprint no encontrado.');
    await repository.upsertSprintFinancial(boardId, sprintId, userId, input, client);
    await activities.create({ boardId, actorId: userId, action: 'sprint.financial_updated', metadata: { sprint_id: sprintId } }, client);
    return { financial: await repository.getSprintFinancial(boardId, sprintId, client), can_edit: true };
  });
}
module.exports = { getCardFinancial, updateCardFinancial, getSprintFinancial, updateSprintFinancial };
