const settingsRepository = require('../repositories/settings.repository');
const boardAccessService = require('./board-access.service');

async function getSettings(userId, boardId) {
  await boardAccessService.authorizeBoard(
    userId,
    boardId,
    boardAccessService.BOARD_OPERATIONS.READ
  );
  return await settingsRepository.findForUser(userId, boardId);
}

async function updateSettings(userId, boardId, settings) {
  await boardAccessService.authorizeBoard(
    userId,
    boardId,
    boardAccessService.BOARD_OPERATIONS.WRITE
  );
  return await settingsRepository.upsert(userId, boardId, settings);
}

async function replaceColorRules(userId, boardId, rules) {
  await boardAccessService.authorizeBoard(
    userId,
    boardId,
    boardAccessService.BOARD_OPERATIONS.WRITE
  );
  return await settingsRepository.replaceColorRules(userId, boardId, rules);
}

module.exports = {
  getSettings,
  updateSettings,
  replaceColorRules
};
