const service=require('../services/project-tools.service');
async function listTools(req,res,next){try{return res.status(200).json({data:await service.listTools(req.user.id,req.params.boardId)});}catch(e){next(e);}}
async function listViewCards(req,res,next){try{return res.status(200).json({data:await service.listViewCards(req.user.id,req.params.boardId,req.params.viewId)});}catch(e){next(e);}}
module.exports={listTools,listViewCards};
