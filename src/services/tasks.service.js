const tasksRepository = require('../repositories/tasks.repository');
const columnsRepository = require('../repositories/columns.repository');
const { NotFoundError, ValidationError } = require('../errors/AppError');

async function getAllActive(userId) {
  return await tasksRepository.findAllActive(userId);
}

async function createTask(userId, data) {
  // Validate that the column belongs to the user
  const column = await columnsRepository.findById(userId, data.column_id);
  if (!column) {
    throw new ValidationError('La columna especificada no existe o no te pertenece.');
  }

  // We could also validate subject_id and priority_id ownership here for strictness
  return await tasksRepository.create(userId, data);
}

async function updateTask(userId, id, data) {
  // Validate column ownership if column is being updated
  if (data.column_id) {
    const column = await columnsRepository.findById(userId, data.column_id);
    if (!column) {
      throw new ValidationError('La columna especificada no existe o no te pertenece.');
    }
  }

  const updated = await tasksRepository.update(userId, id, data);
  if (!updated) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return updated;
}

async function reorderTask(userId, id, columnId, positionOrder) {
  const column = await columnsRepository.findById(userId, columnId);
  if (!column) {
    throw new ValidationError('La columna especificada no existe o no te pertenece.');
  }

  const updated = await tasksRepository.reorder(userId, id, columnId, positionOrder);
  if (!updated) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return updated;
}

async function softDeleteTask(userId, id) {
  const deleted = await tasksRepository.softDelete(userId, id);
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
