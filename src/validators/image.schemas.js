const { z } = require('zod');

const imageMetadataSchema = z.object({
  body: z.object({
    task_id: z.number().int().positive(),
    asset_id: z.string().min(1),
    public_id: z.string().min(1),
    original_filename: z.string().min(1),
    secure_url: z.string().url(),
    resource_type: z.string().min(1),
    format: z.string().min(1),
    version: z.number().int().positive(),
    signature: z.string().min(1)
  })
});

const taskIdParamSchema = z.object({
  params: z.object({
    taskId: z.coerce.number().int().positive('El ID de la tarea debe ser un número positivo')
  })
});

module.exports = {
  imageMetadataSchema,
  taskIdParamSchema
};
