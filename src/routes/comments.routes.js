const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const validate = require('../middlewares/validate.middleware');
const commentsController = require('../controllers/comments.controller');
const schemas = require('../validators/comment.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/timeline', validate(schemas.timelineSchema), commentsController.listTimeline);
router.post(
  '/comments',
  rateLimit('card-comment', 30, 60),
  validate(schemas.taskParamsSchema),
  validate(schemas.commentBodySchema),
  commentsController.createComment
);
router.patch(
  '/comments/:commentId',
  rateLimit('card-comment-edit', 60, 60),
  validate(schemas.commentParamsSchema),
  validate(schemas.commentBodySchema),
  commentsController.updateComment
);
router.delete(
  '/comments/:commentId',
  validate(schemas.commentParamsSchema),
  commentsController.deleteComment
);

module.exports = router;
