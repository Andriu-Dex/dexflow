const { Router } = require('express');
const tasksController = require('../controllers/tasks.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/task.schemas');
const { idParamSchema, boardContextSchema } = require('../validators/catalog.schemas');
const captureBoardContext = require('../middlewares/board-context.middleware');
const locationsController = require('../controllers/locations.controller');
const locationSchemas = require('../validators/location.schemas');
const customFieldsController = require('../controllers/custom-fields.controller');
const customFieldSchemas = require('../validators/custom-field.schemas');
const planningController = require('../controllers/project-planning.controller');
const planningSchemas = require('../validators/project-planning.schemas');
const dependenciesController = require('../controllers/card-dependencies.controller');
const dependencySchemas = require('../validators/card-dependency.schemas');
const resourcesController = require('../controllers/project-resources.controller');
const resourceSchemas = require('../validators/project-resource.schemas');
const financialController = require('../controllers/project-financials.controller');
const financialSchemas = require('../validators/project-financial.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(validate(boardContextSchema));
router.use(captureBoardContext);

router.get('/', tasksController.getAllActive);
router.get('/archived', validate(schemas.archivedTasksSchema), tasksController.getArchivedTasks);

router.get(
  '/:id/custom-fields',
  validate(customFieldSchemas.listCardValuesSchema),
  customFieldsController.listCardValues
);

router.put(
  '/:id/custom-fields',
  validate(customFieldSchemas.updateCardValuesSchema),
  customFieldsController.updateCardValues
);

router.get(
  '/:id/project-planning',
  validate(planningSchemas.getCardPlanningSchema),
  planningController.getCardPlanning
);

router.put(
  '/:id/project-planning',
  validate(planningSchemas.updateCardPlanningSchema),
  planningController.updateCardPlanning
);

router.get(
  '/:id/dependencies',
  validate(dependencySchemas.listDependenciesSchema),
  dependenciesController.listDependencies
);

router.put(
  '/:id/dependencies',
  validate(dependencySchemas.updateDependenciesSchema),
  dependenciesController.updateDependencies
);

router.get(
  '/:id/resources',
  validate(resourceSchemas.listCardResourcesSchema),
  resourcesController.listCardResources
);

router.put(
  '/:id/resources',
  validate(resourceSchemas.updateCardResourcesSchema),
  resourcesController.updateCardResources
);
router.get('/:id/financial', validate(financialSchemas.getCardFinancialSchema), financialController.getCardFinancial);
router.put('/:id/financial', validate(financialSchemas.updateCardFinancialSchema), financialController.updateCardFinancial);

router.get(
  '/:id/location-suggestions',
  rateLimit('location-search', 120, 60),
  validate(idParamSchema),
  validate(locationSchemas.searchLocationSchema),
  locationsController.searchLocations
);

router.patch(
  '/:id/location',
  validate(idParamSchema),
  validate(locationSchemas.updateLocationSchema),
  locationsController.updateLocation
);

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
  '/:id/copy',
  rateLimit('card-transfer', 20, 60),
  validate(idParamSchema),
  validate(schemas.transferTaskSchema),
  tasksController.copyTask
);

router.post(
  '/:id/move',
  rateLimit('card-transfer', 20, 60),
  validate(idParamSchema),
  validate(schemas.transferTaskSchema),
  tasksController.moveTask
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
