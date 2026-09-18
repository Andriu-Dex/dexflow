const customFieldsService = require('../services/custom-fields.service');

async function listDefinitions(req, res, next) {
  try {
    return res.status(200).json({
      data: await customFieldsService.listDefinitions(req.user.id, req.params.boardId)
    });
  } catch (error) {
    next(error);
  }
}

async function createDefinition(req, res, next) {
  try {
    return res.status(201).json({
      data: await customFieldsService.createDefinition(req.user.id, req.params.boardId, req.body)
    });
  } catch (error) {
    next(error);
  }
}

async function updateDefinition(req, res, next) {
  try {
    return res.status(200).json({
      data: await customFieldsService.updateDefinition(
        req.user.id,
        req.params.boardId,
        req.params.fieldId,
        req.body
      )
    });
  } catch (error) {
    next(error);
  }
}

async function deleteDefinition(req, res, next) {
  try {
    return res.status(200).json({
      data: await customFieldsService.deleteDefinition(req.user.id, req.params.boardId, req.params.fieldId)
    });
  } catch (error) {
    next(error);
  }
}

async function listCardValues(req, res, next) {
  try {
    return res.status(200).json({
      data: await customFieldsService.listCardValues(req.user.id, req.params.boardId, req.params.id)
    });
  } catch (error) {
    next(error);
  }
}

async function updateCardValues(req, res, next) {
  try {
    return res.status(200).json({
      data: await customFieldsService.updateCardValues(
        req.user.id,
        req.params.boardId,
        req.params.id,
        req.body.values
      )
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listDefinitions,
  createDefinition,
  updateDefinition,
  deleteDefinition,
  listCardValues,
  updateCardValues
};
