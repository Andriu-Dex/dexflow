const { z } = require('zod');

const searchLocationSchema = z.object({
  query: z.object({
    query: z.string().trim().min(3, 'Escribe al menos 3 caracteres').max(200)
  })
});

const updateLocationSchema = z.object({
  body: z.union([
    z.object({ address_text: z.null() }),
    z.object({
      address_text: z.string().trim().min(1, 'La dirección no puede estar vacía').max(500),
      selection_token: z.string().min(40).max(4096).optional()
    })
  ])
});

module.exports = {
  searchLocationSchema,
  updateLocationSchema
};
