const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const validate = require('../middlewares/validate.middleware');
const attachmentsController = require('../controllers/attachments.controller');
const schemas = require('../validators/attachment.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.taskParamsSchema), attachmentsController.listAttachments);
router.post(
  '/uploads',
  rateLimit('attachment-upload', 30, 60 * 60),
  validate(schemas.createUploadSchema),
  attachmentsController.createUpload
);
router.post(
  '/:attachmentId/confirm',
  rateLimit('attachment-confirm', 30, 60 * 60),
  validate(schemas.confirmUploadSchema),
  attachmentsController.confirmUpload
);
router.post(
  '/links',
  rateLimit('attachment-link', 30, 60 * 60),
  validate(schemas.externalLinkSchema),
  attachmentsController.createExternalLink
);
router.patch(
  '/cover',
  validate(schemas.coverAttachmentSchema),
  attachmentsController.setTaskCover
);
router.patch(
  '/:attachmentId',
  validate(schemas.renameAttachmentSchema),
  attachmentsController.renameAttachment
);
router.get(
  '/:attachmentId/access',
  validate(schemas.attachmentAccessSchema),
  attachmentsController.getAttachmentAccess
);
router.delete(
  '/:attachmentId',
  validate(schemas.attachmentParamsSchema),
  attachmentsController.deleteAttachment
);

module.exports = router;
