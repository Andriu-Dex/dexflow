const catalogsRepository = require('../repositories/catalogs.repository');
const { NotFoundError, ConflictError } = require('../errors/AppError');

// Subjects
async function getAllSubjects(userId) {
  return await catalogsRepository.findAllSubjects(userId);
}

async function createSubject(userId, data) {
  try {
    return await catalogsRepository.createSubject(userId, data);
  } catch (error) {
    if (error.code === '23505') { // unique violation in pg
      throw new ConflictError('Ya existe una materia con ese nombre.');
    }
    throw error;
  }
}

async function updateSubject(userId, id, data) {
  try {
    const updated = await catalogsRepository.updateSubject(userId, id, data);
    if (!updated) {
      throw new NotFoundError('Materia no encontrada o no tienes permisos.');
    }
    return updated;
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una materia con ese nombre.');
    }
    throw error;
  }
}

async function deleteSubject(userId, id) {
  const deleted = await catalogsRepository.deleteSubject(userId, id);
  if (!deleted) {
    throw new NotFoundError('Materia no encontrada o no tienes permisos.');
  }
  return true;
}

// Priorities
async function getAllPriorities(userId) {
  return await catalogsRepository.findAllPriorities(userId);
}

async function createPriority(userId, data) {
  try {
    return await catalogsRepository.createPriority(userId, data);
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una prioridad con ese nombre.');
    }
    throw error;
  }
}

async function updatePriority(userId, id, data) {
  try {
    const updated = await catalogsRepository.updatePriority(userId, id, data);
    if (!updated) {
      throw new NotFoundError('Prioridad no encontrada o no tienes permisos.');
    }
    return updated;
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una prioridad con ese nombre.');
    }
    throw error;
  }
}

async function deletePriority(userId, id) {
  const deleted = await catalogsRepository.deletePriority(userId, id);
  if (!deleted) {
    throw new NotFoundError('Prioridad no encontrada o no tienes permisos.');
  }
  return true;
}

module.exports = {
  getAllSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getAllPriorities,
  createPriority,
  updatePriority,
  deletePriority
};
