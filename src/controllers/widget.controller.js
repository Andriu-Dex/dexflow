const service = require('../services/widget.service');

async function getPreferences(req, res, next) {
  try { res.json({ data: await service.getPreferences(req.user.id) }); }
  catch (error) { next(error); }
}

async function savePreferences(req, res, next) {
  try { res.json({ data: await service.savePreferences(req.user.id, req.body) }); }
  catch (error) { next(error); }
}

module.exports = { getPreferences, savePreferences };
