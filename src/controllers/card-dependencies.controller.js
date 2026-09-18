const dependenciesService = require('../services/card-dependencies.service');

async function listDependencies(req, res, next) {
  try {
    return res.status(200).json({
      data: await dependenciesService.listDependencies(req.user.id, req.params.boardId, req.params.id)
    });
  } catch (error) {
    next(error);
  }
}

async function updateDependencies(req, res, next) {
  try {
    return res.status(200).json({
      data: await dependenciesService.updateDependencies(
        req.user.id,
        req.params.boardId,
        req.params.id,
        req.body.dependencies
      )
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { listDependencies, updateDependencies };
