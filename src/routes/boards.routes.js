const { Router } = require('express');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const boardsController = require('../controllers/boards.controller');
const schemas = require('../validators/board.schemas');

const router = Router();

router.use(authenticate);

router.get('/', validate(schemas.listBoardsSchema), boardsController.listBoards);
router.post('/', validate(schemas.createBoardSchema), boardsController.createBoard);
router.get('/:boardId', validate(schemas.boardIdParamSchema), boardsController.getBoard);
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
