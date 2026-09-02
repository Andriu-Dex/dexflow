const settingsService = require('../services/settings.service');

async function getSettings(req, res, next) {
  try {
    const settings = await settingsService.getSettings(req.user.id, req.boardId);
    res.status(200).json({ data: settings });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const settings = await settingsService.updateSettings(req.user.id, req.boardId, req.body);
    res.status(200).json({ data: settings });
  } catch (error) {
    next(error);
  }
}

async function replaceColorRules(req, res, next) {
  try {
    const rules = await settingsService.replaceColorRules(req.user.id, req.boardId, req.body.rules);
    res.status(200).json({ data: rules });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateSettings,
  replaceColorRules
};
