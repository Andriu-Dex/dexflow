const tasksRepository = require('../repositories/tasks.repository');
const columnsRepository = require('../repositories/columns.repository');
const catalogsRepository = require('../repositories/catalogs.repository');
const { NotFoundError, ValidationError } = require('../errors/AppError');

async function validateRelationships(userId, data) {
  const validations = [];

  if (data.column_id) {
    validations.push(
      columnsRepository.findById(userId, data.column_id).then((column) => {
        if (!column) {
          throw new ValidationError('La columna especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.subject_id) {
    validations.push(
      catalogsRepository.findSubjectById(userId, data.subject_id).then((subject) => {
        if (!subject) {
          throw new ValidationError('La materia especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.priority_id) {
    validations.push(
      catalogsRepository.findPriorityById(userId, data.priority_id).then((priority) => {
        if (!priority) {
          throw new ValidationError('La prioridad especificada no existe o no te pertenece.');
        }
      })
    );
  }

  await Promise.all(validations);
}

async function getAllActive(userId) {
  return await tasksRepository.findAllActive(userId);
}

async function createTask(userId, data) {
  await validateRelationships(userId, data);
  return await tasksRepository.create(userId, data);
}

async function updateTask(userId, id, data) {
  await validateRelationships(userId, data);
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
