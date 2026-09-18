const repository=require('../repositories/project-tools.repository');const {BOARD_OPERATIONS,authorizeBoard}=require('./board-access.service');const {NotFoundError}=require('../errors/AppError');
async function listTools(userId,boardId){await authorizeBoard(userId,boardId,BOARD_OPERATIONS.READ);return repository.listTools(boardId);}
async function listViewCards(userId,boardId,viewId){await authorizeBoard(userId,boardId,BOARD_OPERATIONS.READ);const view=await repository.findView(boardId,viewId);if(!view)throw new NotFoundError('Vista no encontrada.');return{view,cards:await repository.listViewCards(boardId,view)};}
module.exports={listTools,listViewCards};
