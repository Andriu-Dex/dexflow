const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const resourcesRepository = require('../repositories/project-resources.repository');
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

function translateNameConflict(error) {
  if (error.code === '23505') throw new ConflictError('Ya existe un recurso con ese nombre.');
  throw error;
}

async function listResources(userId, boardId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  return {
    items: await resourcesRepository.listResources(boardId),
    can_manage: ['owner', 'admin'].includes(board.role) && !board.is_archived
  };
}

async function createResource(userId, boardId, resource) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      const created = await resourcesRepository.createResource(boardId, userId, resource, client);
      await activitiesRepository.create({
        boardId, actorId: userId, action: 'resource.created', metadata: { resource_id: created.id }
      }, client);
      return resourcesRepository.findResource(boardId, created.id, client);
    });
  } catch (error) {
    return translateNameConflict(error);
  }
}

async function updateResource(userId, boardId, resourceId, resource) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  try {
    return await runTransaction(async (client) => {
      if (!await resourcesRepository.findResource(boardId, resourceId, client)) {
        throw new NotFoundError('Recurso no encontrado.');
      }
      await resourcesRepository.updateResource(boardId, resourceId, resource, client);
      await activitiesRepository.create({
        boardId, actorId: userId, action: 'resource.updated', metadata: { resource_id: resourceId }
      }, client);
      return resourcesRepository.findResource(boardId, resourceId, client);
    });
  } catch (error) {
    return translateNameConflict(error);
  }
}

async function deleteResource(userId, boardId, resourceId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runTransaction(async (client) => {
    if (!await resourcesRepository.findResource(boardId, resourceId, client)) {
      throw new NotFoundError('Recurso no encontrado.');
    }
    if (await resourcesRepository.countCards(boardId, resourceId, client) > 0) {
      throw new ConflictError('No puedes eliminar un recurso asignado a tarjetas.');
    }
    await resourcesRepository.deleteResource(boardId, resourceId, client);
    await activitiesRepository.create({
      boardId, actorId: userId, action: 'resource.deleted', metadata: { resource_id: resourceId }
    }, client);
    return { message: 'Recurso eliminado.' };
  });
}

async function listCardResources(userId, boardId, taskId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const task = await resourcesRepository.findTask(boardId, taskId);
  if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
  return {
    selected: await resourcesRepository.listCardResources(boardId, taskId),
    available: await resourcesRepository.listResources(boardId),
    can_edit: ['owner', 'admin', 'member'].includes(board.role) && !board.is_archived
  };
}

async function updateCardResources(userId, boardId, taskId, resourceIds) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.WRITE);
  return runTransaction(async (client) => {
    const task = await resourcesRepository.findTask(boardId, taskId, client, true);
    if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
    const foundIds = await resourcesRepository.findResourceIds(boardId, resourceIds, client);
    if (foundIds.length !== resourceIds.length) {
      throw new ValidationError('Uno de los recursos seleccionados no pertenece al tablero.');
    }
    await resourcesRepository.replaceCardResources(boardId, taskId, resourceIds, userId, client);
    await activitiesRepository.create({
      boardId,
      taskId,
      actorId: userId,
      action: 'card.resources_updated',
      metadata: { resource_ids: resourceIds }
    }, client);
    return {
      selected: await resourcesRepository.listCardResources(boardId, taskId, client),
      available: await resourcesRepository.listResources(boardId, client),
      can_edit: true
    };
  });
}

module.exports = {
  listResources,
  createResource,
  updateResource,
  deleteResource,
  listCardResources,
  updateCardResources
};
