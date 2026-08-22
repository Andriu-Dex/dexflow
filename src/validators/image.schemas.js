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

module.exports = {
  imageMetadataSchema
};
