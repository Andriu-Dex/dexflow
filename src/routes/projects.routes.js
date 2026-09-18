const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const projectsController = require('../controllers/projects.controller');
const schemas = require('../validators/project.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.boardIdSchema), projectsController.getProject);
router.patch('/', validate(schemas.updateProjectSchema), projectsController.updateProject);
router.get(
  '/participants',
  validate(schemas.listProjectParticipantsSchema),
  projectsController.listParticipants
);

module.exports = router;
