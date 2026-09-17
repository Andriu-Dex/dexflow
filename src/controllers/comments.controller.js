const commentsService = require('../services/comments.service');

async function listTimeline(req, res, next) {
  try {
    const timeline = await commentsService.listTimeline(
      req.user.id,
      Number(req.params.boardId),
      Number(req.params.taskId),
      req.query
    );
    res.status(200).json({ data: timeline });
  } catch (error) {
    next(error);
  }
}

async function createComment(req, res, next) {
  try {
    const comment = await commentsService.createComment(
      req.user.id,
      Number(req.params.boardId),
      Number(req.params.taskId),
      req.body
    );
    res.status(201).json({ data: comment });
  } catch (error) {
    next(error);
  }
}

async function updateComment(req, res, next) {
  try {
    const comment = await commentsService.updateComment(
      req.user.id,
      Number(req.params.boardId),
      Number(req.params.taskId),
      Number(req.params.commentId),
      req.body
    );
    res.status(200).json({ data: comment });
  } catch (error) {
    next(error);
  }
}

async function deleteComment(req, res, next) {
  try {
    await commentsService.deleteComment(
      req.user.id,
      Number(req.params.boardId),
      Number(req.params.taskId),
      Number(req.params.commentId)
    );
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listTimeline,
  createComment,
  updateComment,
  deleteComment
};
