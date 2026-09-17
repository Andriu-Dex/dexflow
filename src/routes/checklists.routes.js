const { Router } = require('express');
const checklistsController = require('../controllers/checklists.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const captureBoardContext = require('../middlewares/board-context.middleware');
const schemas = require('../validators/checklist.schemas');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(validate(schemas.taskParamsSchema));
router.use(captureBoardContext);

router.get('/', checklistsController.listChecklists);
router.post('/', validate(schemas.createChecklistSchema), checklistsController.createChecklist);
router.patch(
  '/:checklistId',
  validate(schemas.checklistParamsSchema),
  validate(schemas.updateChecklistSchema),
  checklistsController.updateChecklist
);
router.delete(
  '/:checklistId',
  validate(schemas.checklistParamsSchema),
  checklistsController.deleteChecklist
);
router.patch(
  '/:checklistId/reorder',
  validate(schemas.checklistParamsSchema),
  validate(schemas.reorderSchema),
  checklistsController.reorderChecklist
);
router.post(
  '/:checklistId/items',
  validate(schemas.checklistParamsSchema),
  validate(schemas.createChecklistItemSchema),
  checklistsController.createItem
);
router.patch(
  '/:checklistId/items/:itemId',
  validate(schemas.itemParamsSchema),
  validate(schemas.updateChecklistItemSchema),
  checklistsController.updateItem
);
router.delete(
  '/:checklistId/items/:itemId',
  validate(schemas.itemParamsSchema),
  checklistsController.deleteItem
);
router.patch(
  '/:checklistId/items/:itemId/reorder',
  validate(schemas.itemParamsSchema),
  validate(schemas.reorderSchema),
  checklistsController.reorderItem
);
router.post(
  '/:checklistId/items/:itemId/convert',
  validate(schemas.itemParamsSchema),
  validate(schemas.convertChecklistItemSchema),
  checklistsController.convertItem
);

module.exports = router;
