const { Router } = require('express');
const tasksController = require('../controllers/tasks.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/task.schemas');
const { idParamSchema } = require('../validators/catalog.schemas');

const router = Router();

router.use(authenticate);

router.get('/', tasksController.getAllActive);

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

router.delete(
  '/:id', 
  validate(idParamSchema),
  tasksController.softDeleteTask
);

module.exports = router;
