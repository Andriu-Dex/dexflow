const { Router } = require('express');
const imagesController = require('../controllers/images.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const rateLimit = require('../middlewares/rate-limit.middleware');
const schemas = require('../validators/image.schemas');
const { idParamSchema } = require('../validators/catalog.schemas');

const router = Router();

router.use(authenticate);

router.get('/signature', rateLimit('image-signature', 30, 60 * 60), imagesController.getSignature);

router.get(
  '/task/:taskId',
  validate(schemas.taskIdParamSchema),
  imagesController.getImages
);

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
