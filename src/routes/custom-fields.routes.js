const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const controller = require('../controllers/custom-fields.controller');
const schemas = require('../validators/custom-field.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.get('/', validate(schemas.listDefinitionsSchema), controller.listDefinitions);
router.post('/', validate(schemas.createDefinitionSchema), controller.createDefinition);
router.put('/:fieldId', validate(schemas.updateDefinitionSchema), controller.updateDefinition);
router.delete('/:fieldId', validate(schemas.deleteDefinitionSchema), controller.deleteDefinition);

module.exports = router;
