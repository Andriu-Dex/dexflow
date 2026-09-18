const { z } = require('zod');

const boardParams = z.object({
  boardId: z.coerce.number().int().positive('El tablero no es válido')
});
const resourceParams = boardParams.extend({
  resourceId: z.coerce.number().int().positive('El recurso no es válido')
});
const taskParams = boardParams.extend({
  id: z.coerce.number().int().positive('La tarjeta no es válida')
});

const resourceBody = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del recurso').max(255),
  resource_type: z.enum(['human', 'hardware', 'software', 'service', 'economic']),
  cost_model: z.string().trim().max(255).nullable(),
  is_critical: z.boolean()
}).strict();

const cardResourcesBody = z.object({
  resource_ids: z.array(z.coerce.number().int().positive()).max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Los recursos no pueden repetirse')
}).strict();

module.exports = {
  listResourcesSchema: z.object({ params: boardParams }),
  createResourceSchema: z.object({ params: boardParams, body: resourceBody }),
  updateResourceSchema: z.object({ params: resourceParams, body: resourceBody }),
  deleteResourceSchema: z.object({ params: resourceParams }),
  listCardResourcesSchema: z.object({ params: taskParams }),
  updateCardResourcesSchema: z.object({ params: taskParams, body: cardResourcesBody })
};
