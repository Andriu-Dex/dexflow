const columnsService = require('../services/columns.service');

async function getAllColumns(req, res, next) {
  try {
    const columns = await columnsService.getAllColumns(req.user.id, req.boardId);
    res.status(200).json({ data: columns });
  } catch (error) {
    next(error);
  }
}

async function createColumn(req, res, next) {
  try {
    const column = await columnsService.createColumn(req.user.id, req.body, req.boardId);
    res.status(201).json({ data: column });
  } catch (error) {
    next(error);
  }
}

async function updateColumn(req, res, next) {
  try {
    const column = await columnsService.updateColumn(req.user.id, req.params.id, req.body, req.boardId);
    res.status(200).json({ data: column });
  } catch (error) {
    next(error);
  }
}

async function reorderColumn(req, res, next) {
  try {
    const column = await columnsService.reorderColumn(
      req.user.id,
      req.params.id,
      req.body.position_order,
      req.boardId
    );
    res.status(200).json({ data: column });
  } catch (error) {
    next(error);
  }
}

async function deleteColumn(req, res, next) {
  try {
    await columnsService.deleteColumn(req.user.id, req.params.id, req.boardId, req.body?.target_column_id ?? null);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllColumns,
  createColumn,
  updateColumn,
  reorderColumn,
  deleteColumn
};
