const checklistsService = require('../services/checklists.service');

async function listChecklists(req, res, next) {
  try {
    const checklists = await checklistsService.listChecklists(
      req.user.id,
      req.boardId,
      Number(req.params.taskId)
    );
    res.status(200).json({ data: checklists });
  } catch (error) {
    next(error);
  }
}

async function createChecklist(req, res, next) {
  try {
    const checklist = await checklistsService.createChecklist(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      req.body.title
    );
    res.status(201).json({ data: checklist });
  } catch (error) {
    next(error);
  }
}

async function updateChecklist(req, res, next) {
  try {
    const checklist = await checklistsService.updateChecklist(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      req.body.title
    );
    res.status(200).json({ data: checklist });
  } catch (error) {
    next(error);
  }
}

async function deleteChecklist(req, res, next) {
  try {
    await checklistsService.deleteChecklist(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId)
    );
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

async function reorderChecklist(req, res, next) {
  try {
    const checklist = await checklistsService.reorderChecklist(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      req.body.position_order
    );
    res.status(200).json({ data: checklist });
  } catch (error) {
    next(error);
  }
}

async function createItem(req, res, next) {
  try {
    const item = await checklistsService.createItem(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      req.body
    );
    res.status(201).json({ data: item });
  } catch (error) {
    next(error);
  }
}

async function updateItem(req, res, next) {
  try {
    const item = await checklistsService.updateItem(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      Number(req.params.itemId),
      req.body
    );
    res.status(200).json({ data: item });
  } catch (error) {
    next(error);
  }
}

async function deleteItem(req, res, next) {
  try {
    await checklistsService.deleteItem(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      Number(req.params.itemId)
    );
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

async function reorderItem(req, res, next) {
  try {
    const item = await checklistsService.reorderItem(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      Number(req.params.itemId),
      req.body.position_order
    );
    res.status(200).json({ data: item });
  } catch (error) {
    next(error);
  }
}

async function convertItem(req, res, next) {
  try {
    const task = await checklistsService.convertItem(
      req.user.id,
      req.boardId,
      Number(req.params.taskId),
      Number(req.params.checklistId),
      Number(req.params.itemId),
      req.body.column_id
    );
    res.status(201).json({ data: task });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listChecklists,
  createChecklist,
  updateChecklist,
  deleteChecklist,
  reorderChecklist,
  createItem,
  updateItem,
  deleteItem,
  reorderItem,
  convertItem
};
