const { Router } = require('express');
const columnsController = require('../controllers/columns.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/catalog.schemas');
const captureBoardContext = require('../middlewares/board-context.middleware');
const { z } = require('zod');

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(validate(schemas.boardContextSchema));
router.use(captureBoardContext);

router.get('/', columnsController.getAllColumns);

router.post(
  '/', 
  validate(schemas.columnSchema), 
  columnsController.createColumn
);

router.put(
  '/:id', 
  validate(schemas.idParamSchema),
  validate(schemas.columnSchema),
  columnsController.updateColumn
);

router.patch(
  '/:id/reorder', 
  validate(schemas.idParamSchema),
  validate(z.object({ body: z.object({ position_order: z.number().int().nonnegative() }) })),
  columnsController.reorderColumn
);

router.delete(
  '/:id', 
  validate(schemas.idParamSchema),
  validate(z.object({ body: z.object({ target_column_id: z.number().int().positive().nullable().optional() }).strict().optional() })),
  columnsController.deleteColumn
);

module.exports = router;
