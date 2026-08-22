const { Router } = require('express');
const imagesController = require('../controllers/images.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/image.schemas');
const { idParamSchema } = require('../validators/catalog.schemas');

const router = Router();

router.use(authenticate);

router.get('/signature', imagesController.getSignature);

router.get('/task/:taskId', imagesController.getImages);

router.post(
  '/', 
  validate(schemas.imageMetadataSchema), 
  imagesController.saveMetadata
);

router.delete(
  '/:id', 
  validate(idParamSchema),
  imagesController.deleteImage
);

module.exports = router;
