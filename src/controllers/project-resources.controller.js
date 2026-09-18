const resourcesService = require('../services/project-resources.service');

async function listResources(req, res, next) {
  try { return res.status(200).json({ data: await resourcesService.listResources(req.user.id, req.params.boardId) }); }
  catch (error) { next(error); }
}
async function createResource(req, res, next) {
  try { return res.status(201).json({ data: await resourcesService.createResource(req.user.id, req.params.boardId, req.body) }); }
  catch (error) { next(error); }
}
async function updateResource(req, res, next) {
  try { return res.status(200).json({ data: await resourcesService.updateResource(req.user.id, req.params.boardId, req.params.resourceId, req.body) }); }
  catch (error) { next(error); }
}
async function deleteResource(req, res, next) {
  try { return res.status(200).json({ data: await resourcesService.deleteResource(req.user.id, req.params.boardId, req.params.resourceId) }); }
  catch (error) { next(error); }
}
async function listCardResources(req, res, next) {
  try { return res.status(200).json({ data: await resourcesService.listCardResources(req.user.id, req.params.boardId, req.params.id) }); }
  catch (error) { next(error); }
}
async function updateCardResources(req, res, next) {
  try { return res.status(200).json({ data: await resourcesService.updateCardResources(req.user.id, req.params.boardId, req.params.id, req.body.resource_ids) }); }
  catch (error) { next(error); }
}

module.exports = { listResources, createResource, updateResource, deleteResource, listCardResources, updateCardResources };
