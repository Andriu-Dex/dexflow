const catalogsService = require('../services/catalogs.service');

// Subjects
async function getAllSubjects(req, res, next) {
  try {
    const subjects = await catalogsService.getAllSubjects(req.user.id, req.boardId);
    res.status(200).json({ data: subjects });
  } catch (error) {
    next(error);
  }
}

async function createSubject(req, res, next) {
  try {
    const subject = await catalogsService.createSubject(req.user.id, req.body, req.boardId);
    res.status(201).json({ data: subject });
  } catch (error) {
    next(error);
  }
}

async function updateSubject(req, res, next) {
  try {
    const subject = await catalogsService.updateSubject(req.user.id, req.params.id, req.body, req.boardId);
    res.status(200).json({ data: subject });
  } catch (error) {
    next(error);
  }
}

async function deleteSubject(req, res, next) {
  try {
    await catalogsService.deleteSubject(req.user.id, req.params.id, req.boardId, req.body?.replacement_id ?? null);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

async function getAllLabels(req, res, next) {
  try {
    const labels = await catalogsService.getAllLabels(req.user.id, req.boardId);
    res.status(200).json({ data: labels });
  } catch (error) {
    next(error);
  }
}

async function createLabel(req, res, next) {
  try {
    const label = await catalogsService.createLabel(req.user.id, req.body, req.boardId);
    res.status(201).json({ data: label });
  } catch (error) {
    next(error);
  }
}

async function updateLabel(req, res, next) {
  try {
    const label = await catalogsService.updateLabel(req.user.id, req.params.id, req.body, req.boardId);
    res.status(200).json({ data: label });
  } catch (error) {
    next(error);
  }
}

async function deleteLabel(req, res, next) {
  try {
    await catalogsService.deleteLabel(req.user.id, req.params.id, req.boardId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

// Priorities
async function getAllPriorities(req, res, next) {
  try {
    const priorities = await catalogsService.getAllPriorities(req.user.id, req.boardId);
    res.status(200).json({ data: priorities });
  } catch (error) {
    next(error);
  }
}

async function createPriority(req, res, next) {
  try {
    const priority = await catalogsService.createPriority(req.user.id, req.body, req.boardId);
    res.status(201).json({ data: priority });
  } catch (error) {
    next(error);
  }
}

async function updatePriority(req, res, next) {
  try {
    const priority = await catalogsService.updatePriority(req.user.id, req.params.id, req.body, req.boardId);
    res.status(200).json({ data: priority });
  } catch (error) {
    next(error);
  }
}

async function deletePriority(req, res, next) {
  try {
    await catalogsService.deletePriority(req.user.id, req.params.id, req.boardId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

async function getSubjectSettings(req, res, next) {
  try { res.json({ data: await catalogsService.getSubjectSettings(req.user.id, req.boardId) }); }
  catch (error) { next(error); }
}

async function saveSubjectSettings(req, res, next) {
  try { res.json({ data: await catalogsService.saveSubjectSettings(req.user.id, req.boardId, req.body.label) }); }
  catch (error) { next(error); }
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
