const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const dependenciesRepository = require('../repositories/card-dependencies.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { NotFoundError, ValidationError } = require('../errors/AppError');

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

async function listDependencies(userId, boardId, taskId) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const task = await dependenciesRepository.findTask(boardId, taskId);
  if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
  return {
    ...await dependenciesRepository.listDependencies(boardId, taskId),
    can_edit: ['owner', 'admin', 'member'].includes(board.role) && !board.is_archived
  };
}

async function updateDependencies(userId, boardId, taskId, dependencies) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.WRITE);
  if (dependencies.some((dependency) => dependency.predecessor_task_id === taskId)) {
    throw new ValidationError('Una tarjeta no puede depender de sí misma.');
  }

  return runTransaction(async (client) => {
    await client.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [boardId]);
    const task = await dependenciesRepository.findTask(boardId, taskId, client, true);
    if (!task || task.deleted_at) throw new NotFoundError('Tarjeta no encontrada.');
    const predecessorIds = dependencies.map((dependency) => dependency.predecessor_task_id);
    const foundIds = await dependenciesRepository.findActiveTaskIds(boardId, predecessorIds, client);
    if (foundIds.length !== predecessorIds.length) {
      throw new ValidationError('Una de las tarjetas predecesoras no pertenece al tablero.');
    }
    const cycleTargets = await dependenciesRepository.findCycleTargets(
      boardId,
      taskId,
      predecessorIds,
      client
    );
    if (cycleTargets.length > 0) {
      throw new ValidationError('Las dependencias seleccionadas crearían un ciclo.');
    }
    await dependenciesRepository.replacePredecessors(
      boardId,
      taskId,
      dependencies,
      userId,
      client
    );
    await activitiesRepository.create({
      boardId,
      taskId,
      actorId: userId,
      action: 'card.dependencies_updated',
      metadata: { predecessor_task_ids: predecessorIds }
    }, client);
    return {
      ...await dependenciesRepository.listDependencies(boardId, taskId, client),
      can_edit: true
    };
  });
}

module.exports = { listDependencies, updateDependencies };
