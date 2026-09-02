const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const captureBoardContext = require('../middlewares/board-context.middleware');
const settingsController = require('../controllers/settings.controller');
const { boardContextSchema } = require('../validators/catalog.schemas');
const settingsSchemas = require('../validators/settings.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(validate(boardContextSchema));
router.use(captureBoardContext);

router.get('/', settingsController.getSettings);
router.put('/', validate(settingsSchemas.settingsSchema), settingsController.updateSettings);
router.put(
  '/color-rules',
  validate(settingsSchemas.colorRulesSchema),
  settingsController.replaceColorRules
);

module.exports = router;
