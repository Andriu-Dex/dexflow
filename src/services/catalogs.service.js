const catalogsRepository = require('../repositories/catalogs.repository');
const boardAccessService = require('./board-access.service');
const { NotFoundError, ConflictError } = require('../errors/AppError');

async function authorizeIfBoardScoped(userId, boardId, operation) {
  if (boardId !== undefined) {
    await boardAccessService.authorizeBoard(userId, boardId, operation);
  }
}

// Subjects
async function getAllSubjects(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return await catalogsRepository.findAllSubjects(userId, boardId);
}

async function createSubject(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    return await catalogsRepository.createSubject(userId, data, boardId);
  } catch (error) {
    if (error.code === '23505') { // unique violation in pg
      throw new ConflictError('Ya existe una materia con ese nombre.');
    }
    throw error;
  }
}

async function updateSubject(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    const updated = await catalogsRepository.updateSubject(userId, id, data, boardId);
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

async function deleteSubject(userId, id, boardId, replacementId = null) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const deleted = await catalogsRepository.deleteSubject(userId, id, boardId, replacementId);
  if (!deleted) {
    throw new NotFoundError('Materia no encontrada o no tienes permisos.');
  }
  return true;
}

async function getSubjectSettings(userId, boardId) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return catalogsRepository.getSubjectSettings(boardId);
}

async function saveSubjectSettings(userId, boardId, label) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return catalogsRepository.saveSubjectSettings(boardId, label);
}

async function getAllLabels(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return catalogsRepository.findAllLabels(boardId);
}

async function createLabel(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    return await catalogsRepository.createLabel(userId, boardId, data);
  } catch (error) {
    if (error.code === '23505') throw new ConflictError('Ya existe una etiqueta con ese nombre.');
    throw error;
  }
}

async function updateLabel(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    const updated = await catalogsRepository.updateLabel(boardId, id, data);
    if (!updated) throw new NotFoundError('Etiqueta no encontrada o no tienes permisos.');
    return updated;
  } catch (error) {
    if (error.code === '23505') throw new ConflictError('Ya existe una etiqueta con ese nombre.');
    throw error;
  }
}

async function deleteLabel(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const deleted = await catalogsRepository.deleteLabel(boardId, id);
  if (!deleted) throw new NotFoundError('Etiqueta no encontrada o no tienes permisos.');
  return true;
}

// Priorities
async function getAllPriorities(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return await catalogsRepository.findAllPriorities(userId, boardId);
}

async function createPriority(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    return await catalogsRepository.createPriority(userId, data, boardId);
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una prioridad con ese nombre.');
    }
    throw error;
  }
}

async function updatePriority(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  try {
    const updated = await catalogsRepository.updatePriority(userId, id, data, boardId);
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

async function deletePriority(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const deleted = await catalogsRepository.deletePriority(userId, id, boardId);
  if (!deleted) {
    throw new NotFoundError('Prioridad no encontrada o no tienes permisos.');
  }
  return true;
}

module.exports = {
  getSubjectSettings,
  saveSubjectSettings,
  getAllSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  getAllLabels,
  createLabel,
  updateLabel,
  deleteLabel,
  getAllPriorities,
  createPriority,
  updatePriority,
  deletePriority
};
