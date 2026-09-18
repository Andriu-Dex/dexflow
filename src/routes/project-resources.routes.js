const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const controller = require('../controllers/project-resources.controller');
const schemas = require('../validators/project-resource.schemas');

const router = Router({ mergeParams: true });
router.use(authenticate);
router.get('/', validate(schemas.listResourcesSchema), controller.listResources);
router.post('/', validate(schemas.createResourceSchema), controller.createResource);
router.put('/:resourceId', validate(schemas.updateResourceSchema), controller.updateResource);
router.delete('/:resourceId', validate(schemas.deleteResourceSchema), controller.deleteResource);

module.exports = router;
