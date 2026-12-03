const inbox = require('../services/inbox.service');

exports.list = async (req, res, next) => {
  try { res.json({ data: await inbox.list(req.user.id, req.query) }); }
  catch (error) { next(error); }
};

exports.markRead = async (req, res, next) => {
  try {
    await inbox.markRead(req.user.id, req.params.kind, req.params.id);
    res.sendStatus(204);
  } catch (error) { next(error); }
};

exports.markAllRead = async (req, res, next) => {
  try {
    await inbox.markAllRead(req.user.id);
    res.sendStatus(204);
  } catch (error) { next(error); }
};
