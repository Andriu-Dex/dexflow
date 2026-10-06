const boardsRepository = require('../repositories/boards.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { NotFoundError } = require('../errors/AppError');

async function listBoards(userId, { limit, offset, archived = 'all' }) {
  const rows = await boardsRepository.findAllForUser(userId, limit + 1, offset, archived);
  const hasMore = rows.length > limit;

  return {
    items: hasMore ? rows.slice(0, limit) : rows,
    ...(rows.length === 0 && offset === 0 ? { creation_workspace: await boardsRepository.findCreationWorkspace(userId) } : {}),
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

async function updateBoard(userId, boardId, data) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  const board = await boardsRepository.update(boardId, data);
  if (!board) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  return board;
}

async function duplicateBoard(userId, boardId, data) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  const board = await boardsRepository.duplicate(userId, boardId, data);
  if (!board) {
    throw new NotFoundError('El espacio de trabajo no está disponible o no puedes crear tableros en él.');
  }
  return board;
}

async function archiveBoard(userId, boardId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  const board = await boardsRepository.setArchived(boardId, true);
  if (!board) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  return board;
}

async function restoreBoard(userId, boardId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.RESTORE);
  const board = await boardsRepository.setArchived(boardId, false);
  if (!board) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  return board;
}

async function deleteBoard(userId, boardId, confirmationName) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.DELETE);
  if (!await boardsRepository.removeOwnedBoard(userId, boardId, confirmationName)) {
    throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  }
}

module.exports = {
  listBoards,
  getBoard,
  createBoard,
  updateBoard,
  duplicateBoard,
  archiveBoard,
  restoreBoard,
  deleteBoard
};
