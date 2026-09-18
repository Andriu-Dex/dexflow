const { z } = require('zod');
const boardParams=z.object({boardId:z.coerce.number().int().positive()});
const viewParams=boardParams.extend({viewId:z.coerce.number().int().positive()});
module.exports={listToolsSchema:z.object({params:boardParams}),listViewCardsSchema:z.object({params:viewParams})};
