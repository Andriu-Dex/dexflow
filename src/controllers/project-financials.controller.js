const service = require('../services/project-financials.service');
async function getCardFinancial(req,res,next){try{return res.status(200).json({data:await service.getCardFinancial(req.user.id,req.params.boardId,req.params.id)});}catch(e){next(e);}}
async function updateCardFinancial(req,res,next){try{return res.status(200).json({data:await service.updateCardFinancial(req.user.id,req.params.boardId,req.params.id,req.body)});}catch(e){next(e);}}
async function getSprintFinancial(req,res,next){try{return res.status(200).json({data:await service.getSprintFinancial(req.user.id,req.params.boardId,req.params.sprintId)});}catch(e){next(e);}}
async function updateSprintFinancial(req,res,next){try{return res.status(200).json({data:await service.updateSprintFinancial(req.user.id,req.params.boardId,req.params.sprintId,req.body)});}catch(e){next(e);}}
module.exports={getCardFinancial,updateCardFinancial,getSprintFinancial,updateSprintFinancial};
