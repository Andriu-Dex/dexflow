const projectsService = require('../services/projects.service');

async function getProject(req, res, next) {
  try {
    const project = await projectsService.getProject(req.user.id, req.params.boardId);
    return res.status(200).json({ data: project });
  } catch (error) {
    next(error);
  }
}

async function listParticipants(req, res, next) {
  try {
    const result = await projectsService.listParticipants(
      req.user.id,
      req.params.boardId,
      req.query
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function updateProject(req, res, next) {
  try {
    const settings = await projectsService.updateProject(
      req.user.id,
      req.params.boardId,
      req.body
    );
    return res.status(200).json({ data: settings });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getProject,
  listParticipants,
  updateProject
};
