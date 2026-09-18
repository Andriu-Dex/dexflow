const pool = require('../config/database');
const projectsRepository = require('../repositories/projects.repository');
const activitiesRepository = require('../repositories/activities.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { ValidationError } = require('../errors/AppError');

async function getProject(userId, boardId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const settings = await projectsRepository.getSettings(boardId);
  return {
    settings,
    can_edit: ['owner', 'admin'].includes(board.role) && !board.is_archived
  };
}

async function listParticipants(userId, boardId, { limit, offset }) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const rows = await projectsRepository.listParticipants(boardId, limit + 1, offset);
  const hasMore = rows.length > limit;
  return {
    items: hasMore ? rows.slice(0, limit) : rows,
    pagination: { limit, offset, has_more: hasMore }
  };
}

function comparableValue(value) {
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value ?? null);
}

async function updateProject(userId, boardId, settings) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  const participantIds = [
    settings.project_manager_participant_id,
    settings.reviewer_participant_id
  ].filter(Boolean).map(String);
  const existingIds = await projectsRepository.findParticipantIds(boardId, participantIds);
  if (existingIds.length !== new Set(participantIds).size) {
    throw new ValidationError('Una de las personas seleccionadas no pertenece al proyecto.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previous = await projectsRepository.getSettings(boardId, client);
    const updated = await projectsRepository.upsertSettings(boardId, userId, settings, client);
    const changedFields = Object.keys(settings).filter(
      (field) => comparableValue(previous?.[field]) !== comparableValue(settings[field])
    );
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'project.settings_updated',
      metadata: { changed_fields: changedFields }
    }, client);
    await client.query('COMMIT');
    return updated;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  getProject,
  listParticipants,
  updateProject
};
