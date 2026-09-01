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

module.exports = router;
