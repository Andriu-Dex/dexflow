const boardPortabilityService = require('../services/board-portability.service');

function getFileMetadata(req) {
  return {
    fileName: req.get('X-Import-Filename'),
    mimeType: req.get('X-Import-Mime')
  };
}

async function exportBoard(req, res, next) {
  try {
    const result = await boardPortabilityService.exportBoard(req.user.id, req.params.boardId);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(result.contents);
  } catch (error) {
    next(error);
  }
}

async function previewImport(req, res, next) {
  try {
    const preview = await boardPortabilityService.previewImport(
      req.user.id,
      req.query.workspace_id,
      req.body,
      getFileMetadata(req)
    );
    return res.status(200).json({ data: preview });
  } catch (error) {
    next(error);
  }
}

async function importBoard(req, res, next) {
  try {
    const result = await boardPortabilityService.importBoard(
      req.user.id,
      req.query.workspace_id,
      req.body,
      req.get('X-Import-Token'),
      getFileMetadata(req)
    );
    return res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  exportBoard,
  previewImport,
  importBoard
};
