const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const controller = require('../controllers/project-planning.controller');
const schemas = require('../validators/project-planning.schemas');
const financialController = require('../controllers/project-financials.controller');
const financialSchemas = require('../validators/project-financial.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.listSprintsSchema), controller.listSprints);
router.post('/', validate(schemas.createSprintSchema), controller.createSprint);
router.put('/:sprintId', validate(schemas.updateSprintSchema), controller.updateSprint);
router.delete('/:sprintId', validate(schemas.deleteSprintSchema), controller.deleteSprint);
router.get('/:sprintId/financial', validate(financialSchemas.getSprintFinancialSchema), financialController.getSprintFinancial);
router.put('/:sprintId/financial', validate(financialSchemas.updateSprintFinancialSchema), financialController.updateSprintFinancial);

module.exports = router;
