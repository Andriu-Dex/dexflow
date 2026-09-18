const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const planningRepository = require('../repositories/project-planning.repository');
const projectsRepository = require('../repositories/projects.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { ConflictError, NotFoundError, ValidationError } = require('../errors/AppError');

async function runTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function translateSprintConflict(error) {
  if (error.code === '23505') {
    throw new ConflictError('Ya existe un sprint con ese nombre.');
  }
  throw error;
}

async function listSprints(userId, boardId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  return {
    items: await planningRepository.listSprints(boardId),
    can_manage: ['owner', 'admin'].includes(board.role) && !board.is_archived
  };
}

async function createSprint(userId, boardId, sprint) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      await planningRepository.lockBoard(boardId, client);
      const position = await planningRepository.getNextSprintPosition(boardId, client);
      if (position >= 100) throw new ValidationError('El tablero alcanzó el límite de 100 sprints.');
      const created = await planningRepository.createSprint(boardId, userId, sprint, position, client);
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'sprint.created',
        metadata: { sprint_id: created.id }
      }, client);
      return planningRepository.findSprint(boardId, created.id, client);
    });
  } catch (error) {
    return translateSprintConflict(error);
  }
}

async function updateSprint(userId, boardId, sprintId, sprint) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      const existing = await planningRepository.findSprint(boardId, sprintId, client);
      if (!existing) throw new NotFoundError('Sprint no encontrado.');
      const updated = await planningRepository.updateSprint(boardId, sprintId, sprint, client);
      if (!updated) throw new NotFoundError('Sprint no encontrado.');
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'sprint.updated',
        metadata: { sprint_id: sprintId }
      }, client);
      return planningRepository.findSprint(boardId, sprintId, client);
    });
  } catch (error) {
    return translateSprintConflict(error);
  }
}

async function deleteSprint(userId, boardId, sprintId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runTransaction(async (client) => {
    const existing = await planningRepository.findSprint(boardId, sprintId, client);
    if (!existing) throw new NotFoundError('Sprint no encontrado.');
    if (await planningRepository.countSprintCards(boardId, sprintId, client) > 0) {
      throw new ConflictError('No puedes eliminar un sprint que todavía tiene tarjetas asignadas.');
    }
    await planningRepository.deleteSprint(boardId, sprintId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'sprint.deleted',
      metadata: { sprint_id: sprintId }
    }, client);
    return { message: 'Sprint eliminado.' };
  });
}

async function getCardPlanning(userId, boardId, taskId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const planning = await planningRepository.findTaskPlanning(boardId, taskId);
  if (!planning) throw new NotFoundError('Tarjeta no encontrada.');
  return {
    ...planning,
    can_edit: ['owner', 'admin', 'member'].includes(board.role) && !board.is_archived
  };
}

function comparable(value) {
  return JSON.stringify(value ?? null);
}

function comparableDeliverable(deliverable) {
  if (!deliverable) return null;
  return {
    title: deliverable.title,
    is_required: deliverable.is_required,
    classification: deliverable.classification,
    counts_as_deliverable: deliverable.counts_as_deliverable,
    evidence_required: deliverable.evidence_required,
    acceptance_status: deliverable.acceptance_status,
    reviewer_participant_id: deliverable.reviewer_participant_id === null
      ? null
      : Number(deliverable.reviewer_participant_id),
    reviewed_at: deliverable.reviewed_at ? new Date(deliverable.reviewed_at).toISOString() : null,
    review_comments: deliverable.review_comments
  };
}

async function updateCardPlanning(userId, boardId, taskId, input) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.WRITE);
  const sprintIds = input.sprint_ids.map(String);
  if ((await planningRepository.findSprintIds(boardId, sprintIds)).length !== sprintIds.length) {
    throw new ValidationError('Uno de los sprints seleccionados no pertenece al tablero.');
  }
  const reviewerId = input.deliverable?.reviewer_participant_id;
  if (reviewerId) {
    const participants = await projectsRepository.findParticipantIds(boardId, [String(reviewerId)]);
    if (participants.length !== 1) {
      throw new ValidationError('La persona revisora no pertenece al proyecto.');
    }
  }

  return runTransaction(async (client) => {
    const previous = await planningRepository.findTaskPlanning(boardId, taskId, client, true);
    if (!previous) throw new NotFoundError('Tarjeta no encontrada.');
    await planningRepository.updateCardType(boardId, taskId, input.card_type, client);
    await planningRepository.replaceCardSprints(boardId, taskId, input.sprint_ids, client);
    if (input.deliverable) {
      await planningRepository.upsertDeliverable(
        boardId,
        taskId,
        userId,
        input.deliverable,
        client
      );
    } else {
      await planningRepository.deleteDeliverable(boardId, taskId, client);
    }
    const previousSprintIds = previous.sprints.map((sprint) => Number(sprint.id)).sort((a, b) => a - b);
    const nextSprintIds = [...input.sprint_ids].sort((a, b) => a - b);
    const changedFields = [
      previous.card_type !== input.card_type ? 'card_type' : null,
      comparable(previousSprintIds) !== comparable(nextSprintIds) ? 'sprint_ids' : null,
      comparable(comparableDeliverable(previous.deliverable))
        !== comparable(comparableDeliverable(input.deliverable)) ? 'deliverable' : null
    ].filter(Boolean);
    await activitiesRepository.create({
      boardId,
      taskId,
      actorId: userId,
      action: 'card.project_planning_updated',
      metadata: { changed_fields: changedFields }
    }, client);
    return planningRepository.findTaskPlanning(boardId, taskId, client);
  });
}

module.exports = {
  listSprints,
  createSprint,
  updateSprint,
  deleteSprint,
  getCardPlanning,
  updateCardPlanning
};
