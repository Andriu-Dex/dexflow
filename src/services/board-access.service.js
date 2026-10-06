const boardsRepository = require('../repositories/boards.repository');
const { NotFoundError, ForbiddenError, ConflictError } = require('../errors/AppError');

const BOARD_OPERATIONS = Object.freeze({
  READ: 'read',
  WRITE: 'write',
  ADMINISTER: 'administer',
  RESTORE: 'restore',
  DELETE: 'delete'
});

const allowedRoles = Object.freeze({
  [BOARD_OPERATIONS.READ]: new Set(['owner', 'admin', 'member', 'viewer']),
  [BOARD_OPERATIONS.WRITE]: new Set(['owner', 'admin', 'member']),
  [BOARD_OPERATIONS.ADMINISTER]: new Set(['owner', 'admin']),
  [BOARD_OPERATIONS.RESTORE]: new Set(['owner', 'admin']),
  [BOARD_OPERATIONS.DELETE]: new Set(['owner'])
});

async function authorizeBoard(userId, boardId, operation) {
  const roles = allowedRoles[operation];
  if (!roles) {
    throw new Error(`Unknown board operation: ${operation}`);
  }

  const board = await boardsRepository.findAccess(userId, boardId);
  if (!board) {
    throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  }
  if (!roles.has(board.role)) {
    throw new ForbiddenError('Tu rol no permite realizar esta acción.');
  }
  if (![BOARD_OPERATIONS.READ, BOARD_OPERATIONS.RESTORE, BOARD_OPERATIONS.DELETE].includes(operation) && board.is_archived) {
    throw new ConflictError('No puedes modificar un tablero archivado.');
  }

  return board;
}

module.exports = {
  BOARD_OPERATIONS,
  authorizeBoard
};
