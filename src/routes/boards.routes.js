const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const boardsController = require('../controllers/boards.controller');
const schemas = require('../validators/board.schemas');
const portabilityController = require('../controllers/board-portability.controller');
const portabilitySchemas = require('../validators/board-portability.schemas');
const rateLimit = require('../middlewares/rate-limit.middleware');

const router = Router();

router.use(authenticate);

router.get('/', validate(schemas.listBoardsSchema), boardsController.listBoards);
router.post('/', validate(schemas.createBoardSchema), boardsController.createBoard);
router.post(
  '/import/preview',
  rateLimit('board-import-preview', 20, 60 * 60),
  validate(portabilitySchemas.importRequestSchema),
  portabilityController.previewImport
);
router.post(
  '/import',
  rateLimit('board-import', 10, 60 * 60),
  validate(portabilitySchemas.importRequestSchema),
  portabilityController.importBoard
);
router.get('/:boardId', validate(schemas.boardIdParamSchema), boardsController.getBoard);
router.delete('/:boardId', rateLimit('board-delete', 10, 60 * 60),
  validate(schemas.boardIdParamSchema), validate(schemas.deleteBoardSchema), boardsController.deleteBoard);
router.get(
  '/:boardId/export',
  rateLimit('board-export', 20, 60 * 60),
  validate(schemas.boardIdParamSchema),
  portabilityController.exportBoard
);
router.patch(
  '/:boardId',
  validate(schemas.boardIdParamSchema),
  validate(schemas.updateBoardSchema),
  boardsController.updateBoard
);
router.post(
  '/:boardId/duplicate',
  validate(schemas.boardIdParamSchema),
  validate(schemas.duplicateBoardSchema),
  boardsController.duplicateBoard
);
router.post(
  '/:boardId/archive',
  validate(schemas.boardIdParamSchema),
  boardsController.archiveBoard
);
router.post(
  '/:boardId/restore',
  validate(schemas.boardIdParamSchema),
  boardsController.restoreBoard
);

module.exports = router;
