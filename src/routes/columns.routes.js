const { Router } = require('express');
const columnsController = require('../controllers/columns.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/catalog.schemas');
const { z } = require('zod');

const router = Router();

router.use(authenticate);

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
  columnsController.deleteColumn
);

module.exports = router;
