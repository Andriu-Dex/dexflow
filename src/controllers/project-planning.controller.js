const planningService = require('../services/project-planning.service');

async function listSprints(req, res, next) {
  try {
    return res.status(200).json({ data: await planningService.listSprints(req.user.id, req.params.boardId) });
  } catch (error) {
    next(error);
  }
}

async function createSprint(req, res, next) {
  try {
    return res.status(201).json({
      data: await planningService.createSprint(req.user.id, req.params.boardId, req.body)
    });
  } catch (error) {
    next(error);
  }
}

async function updateSprint(req, res, next) {
  try {
    return res.status(200).json({
      data: await planningService.updateSprint(
        req.user.id,
        req.params.boardId,
        req.params.sprintId,
        req.body
      )
    });
  } catch (error) {
    next(error);
  }
}

async function deleteSprint(req, res, next) {
  try {
    return res.status(200).json({
      data: await planningService.deleteSprint(req.user.id, req.params.boardId, req.params.sprintId)
    });
  } catch (error) {
    next(error);
  }
}

async function getCardPlanning(req, res, next) {
  try {
    return res.status(200).json({
      data: await planningService.getCardPlanning(req.user.id, req.params.boardId, req.params.id)
    });
  } catch (error) {
    next(error);
  }
}

async function updateCardPlanning(req, res, next) {
  try {
    return res.status(200).json({
      data: await planningService.updateCardPlanning(
        req.user.id,
        req.params.boardId,
        req.params.id,
        req.body
      )
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listSprints,
  createSprint,
  updateSprint,
  deleteSprint,
  getCardPlanning,
  updateCardPlanning
};
