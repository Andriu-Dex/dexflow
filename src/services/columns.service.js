const columnsRepository = require('../repositories/columns.repository');
const boardAccessService = require('./board-access.service');
const { NotFoundError, ConflictError } = require('../errors/AppError');

async function authorizeIfBoardScoped(userId, boardId, operation) {
  if (boardId !== undefined) {
    await boardAccessService.authorizeBoard(userId, boardId, operation);
  }
}

async function getAllColumns(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return await columnsRepository.findAll(userId, boardId);
}

async function createColumn(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    return await columnsRepository.create(userId, data, boardId);
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una columna con ese nombre.');
    }
    throw error;
  }
}

async function updateColumn(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    const updated = await columnsRepository.update(userId, id, data, boardId);
    if (!updated) {
      throw new NotFoundError('Columna no encontrada o no tienes permisos.');
    }
    return updated;
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una columna con ese nombre.');
    }
    throw error;
  }
}

async function reorderColumn(userId, id, newPositionOrder, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const updated = await columnsRepository.updateOrder(userId, id, newPositionOrder, boardId);
  if (!updated) {
    throw new NotFoundError('Columna no encontrada o no tienes permisos.');
  }
  return updated;
}

async function deleteColumn(userId, id, boardId, targetColumnId = null) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    const deleted = await columnsRepository.deleteColumn(userId, id, boardId, targetColumnId);
    if (!deleted) {
      throw new NotFoundError('Columna no encontrada o no tienes permisos.');
    }
    return true;
  } catch (error) {
    if (error.code === '23503') { // foreign key violation
      throw new ConflictError('No se puede eliminar la columna porque contiene tareas. Vacíala primero.');
    }
    throw error;
  }
}

module.exports = {
  getAllColumns,
  createColumn,
  updateColumn,
  reorderColumn,
  deleteColumn
};
