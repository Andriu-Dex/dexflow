const columnsRepository = require('../repositories/columns.repository');
const { NotFoundError, ConflictError } = require('../errors/AppError');

async function getAllColumns(userId) {
  return await columnsRepository.findAll(userId);
}

async function createColumn(userId, data) {
  try {
    return await columnsRepository.create(userId, data);
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una columna con ese nombre.');
    }
    throw error;
  }
}

async function updateColumn(userId, id, data) {
  try {
    const updated = await columnsRepository.update(userId, id, data);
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

async function reorderColumn(userId, id, newPositionOrder) {
  const updated = await columnsRepository.updateOrder(userId, id, newPositionOrder);
  if (!updated) {
    throw new NotFoundError('Columna no encontrada o no tienes permisos.');
  }
  return updated;
}

async function deleteColumn(userId, id) {
  try {
    const deleted = await columnsRepository.deleteColumn(userId, id);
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
