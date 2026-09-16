const { Router } = require('express');
const tasksController = require('../controllers/tasks.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/task.schemas');
const { idParamSchema, boardContextSchema } = require('../validators/catalog.schemas');
const captureBoardContext = require('../middlewares/board-context.middleware');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(validate(boardContextSchema));
router.use(captureBoardContext);

router.get('/', tasksController.getAllActive);
router.get('/archived', validate(schemas.archivedTasksSchema), tasksController.getArchivedTasks);

router.post(
  '/', 
  validate(schemas.taskSchema), 
  tasksController.createTask
);

router.put(
  '/:id', 
  validate(idParamSchema),
  validate(schemas.taskSchema),
  tasksController.updateTask
);

router.patch(
  '/:id/reorder', 
  validate(idParamSchema),
  validate(schemas.reorderTaskSchema),
  tasksController.reorderTask
);

router.post(
  '/:id/restore',
  validate(idParamSchema),
  tasksController.restoreTask
);

router.delete(
  '/:id/permanent',
  validate(idParamSchema),
  tasksController.hardDeleteTask
);

router.delete(
  '/:id', 
  validate(idParamSchema),
  tasksController.softDeleteTask
);

module.exports = router;
