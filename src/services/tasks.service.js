const tasksRepository = require('../repositories/tasks.repository');
const columnsRepository = require('../repositories/columns.repository');
const catalogsRepository = require('../repositories/catalogs.repository');
const boardAccessService = require('./board-access.service');
const { NotFoundError, ValidationError } = require('../errors/AppError');

async function authorizeIfBoardScoped(userId, boardId, operation) {
  if (boardId !== undefined) {
    await boardAccessService.authorizeBoard(userId, boardId, operation);
  }
}

async function validateRelationships(userId, data, boardId) {
  const validations = [];

  if (data.column_id) {
    validations.push(
      columnsRepository.findById(userId, data.column_id, boardId).then((column) => {
        if (!column) {
          throw new ValidationError('La columna especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.subject_id) {
    validations.push(
      catalogsRepository.findSubjectById(userId, data.subject_id, boardId).then((subject) => {
        if (!subject) {
          throw new ValidationError('La materia especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.priority_id) {
    validations.push(
      catalogsRepository.findPriorityById(userId, data.priority_id, boardId).then((priority) => {
        if (!priority) {
          throw new ValidationError('La prioridad especificada no existe o no te pertenece.');
        }
      })
    );
  }

  await Promise.all(validations);
}

async function getAllActive(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return await tasksRepository.findAllActive(userId, boardId);
}

async function createTask(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  await validateRelationships(userId, data, boardId);
  return await tasksRepository.create(userId, data, boardId);
}

async function updateTask(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  await validateRelationships(userId, data, boardId);
  const updated = await tasksRepository.update(userId, id, data, boardId);
  if (!updated) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return updated;
}

async function reorderTask(userId, id, columnId, positionOrder, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const column = await columnsRepository.findById(userId, columnId, boardId);
  if (!column) {
    throw new ValidationError('La columna especificada no existe o no te pertenece.');
  }

  const updated = await tasksRepository.reorder(userId, id, columnId, positionOrder, boardId);
  if (!updated) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return updated;
}

async function softDeleteTask(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const deleted = await tasksRepository.softDelete(userId, id, boardId);
  if (!deleted) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return true;
}

module.exports = {
  getAllActive,
  createTask,
  updateTask,
  reorderTask,
  softDeleteTask
};
