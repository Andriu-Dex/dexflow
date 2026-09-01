function captureBoardContext(req, res, next) {
  req.boardId = req.params.boardId === undefined ? undefined : Number(req.params.boardId);
  next();
}

module.exports = captureBoardContext;
