const tasksService = require('../services/tasks.service');

async function getAllActive(req, res, next) {
  try {
    const tasks = await tasksService.getAllActive(req.user.id, req.boardId);
    res.status(200).json({ data: tasks });
  } catch (error) {
    next(error);
  }
}

async function createTask(req, res, next) {
  try {
    const task = await tasksService.createTask(req.user.id, req.body, req.boardId);
    res.status(201).json({ data: task });
  } catch (error) {
    next(error);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await tasksService.updateTask(req.user.id, req.params.id, req.body, req.boardId);
    res.status(200).json({ data: task });
  } catch (error) {
    next(error);
  }
}

async function reorderTask(req, res, next) {
  try {
    const { column_id, position_order } = req.body;
    const task = await tasksService.reorderTask(
      req.user.id,
      req.params.id,
      column_id,
      position_order,
      req.boardId
    );
    res.status(200).json({ data: task });
  } catch (error) {
    next(error);
  }
}

async function softDeleteTask(req, res, next) {
  try {
    await tasksService.softDeleteTask(req.user.id, req.params.id, req.boardId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllActive,
  createTask,
  updateTask,
  reorderTask,
  softDeleteTask
};
