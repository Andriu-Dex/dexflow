const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const membersController = require('../controllers/members.controller');
const schemas = require('../validators/member.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.listMembersSchema), membersController.listMembers);
router.post('/leave', validate(schemas.boardIdSchema), membersController.leaveBoard);
router.patch(
  '/:memberId',
  validate(schemas.updateMemberRoleSchema),
  membersController.updateMemberRole
);
router.delete('/:memberId', validate(schemas.memberIdSchema), membersController.removeMember);
router.post(
  '/:memberId/transfer-ownership',
  validate(schemas.memberIdSchema),
  membersController.transferOwnership
);

module.exports = router;
