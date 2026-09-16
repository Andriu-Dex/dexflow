const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const validate = require('../middlewares/validate.middleware');
const invitationsController = require('../controllers/invitations.controller');
const schemas = require('../validators/invitation.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.listInvitationsSchema), invitationsController.listInvitations);
router.post(
  '/',
  rateLimit('board-invitation', 10, 60 * 60),
  validate(schemas.createInvitationSchema),
  invitationsController.createInvitation
);
router.post(
  '/:invitationId/resend',
  rateLimit('board-invitation-resend', 5, 60 * 60),
  validate(schemas.resendInvitationSchema),
  invitationsController.resendInvitation
);
router.delete(
  '/:invitationId',
  validate(schemas.invitationIdSchema),
  invitationsController.cancelInvitation
);

module.exports = router;
