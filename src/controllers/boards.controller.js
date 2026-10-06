const boardsService = require('../services/boards.service');

async function listBoards(req, res, next) {
  try {
    const result = await boardsService.listBoards(req.user.id, req.query);
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function getBoard(req, res, next) {
  try {
    const board = await boardsService.getBoard(req.user.id, req.params.boardId);
    return res.status(200).json({ data: board });
  } catch (error) {
    next(error);
  }
}

async function createBoard(req, res, next) {
  try {
    const board = await boardsService.createBoard(req.user.id, req.body);
    return res.status(201).json({ data: board });
  } catch (error) {
    next(error);
  }
}

async function updateBoard(req, res, next) {
  try {
    const board = await boardsService.updateBoard(req.user.id, req.params.boardId, req.body);
    return res.status(200).json({ data: board });
  } catch (error) {
    next(error);
  }
}

async function duplicateBoard(req, res, next) {
  try {
    const board = await boardsService.duplicateBoard(req.user.id, req.params.boardId, req.body);
    return res.status(201).json({ data: board });
  } catch (error) {
    next(error);
  }
}

async function archiveBoard(req, res, next) {
  try {
    const board = await boardsService.archiveBoard(req.user.id, req.params.boardId);
    return res.status(200).json({ data: board });
  } catch (error) {
    next(error);
  }
}

async function restoreBoard(req, res, next) {
  try {
    const board = await boardsService.restoreBoard(req.user.id, req.params.boardId);
    return res.status(200).json({ data: board });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  deleteBoard: async (req, res, next) => {
    try {
      await boardsService.deleteBoard(req.user.id, req.params.boardId, req.body.confirmation_name);
      res.status(204).end();
    } catch (error) { next(error); }
  },
  listBoards,
  getBoard,
  createBoard,
  updateBoard,
  duplicateBoard,
  archiveBoard,
  restoreBoard
};
