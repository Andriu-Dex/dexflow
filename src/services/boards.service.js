const boardsRepository = require('../repositories/boards.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { NotFoundError } = require('../errors/AppError');

async function listBoards(userId, { limit, offset }) {
  const rows = await boardsRepository.findAllForUser(userId, limit + 1, offset);
  const hasMore = rows.length > limit;

  return {
    items: hasMore ? rows.slice(0, limit) : rows,
    pagination: {
      limit,
      offset,
      has_more: hasMore
    }
  };
}

async function getBoard(userId, boardId) {
  return authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
}

async function createBoard(userId, data) {
  const board = await boardsRepository.create(userId, data);
  if (!board) {
    throw new NotFoundError('Espacio de trabajo no encontrado o no puedes crear tableros en él.');
  }
  return board;
}

module.exports = {
  listBoards,
  getBoard,
  createBoard
};
