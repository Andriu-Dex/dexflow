const { z } = require('zod');

const idParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'El ID debe ser un número')
  })
});

const columnSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: z.string().trim().min(1, 'El color es obligatorio').max(50),
    is_done: z.boolean().optional(),
    position_order: z.number().int().optional()
  })
});

const subjectSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: z.string().trim().min(1, 'El color es obligatorio').max(50)
  })
});

const prioritySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: z.string().trim().min(1, 'El color es obligatorio').max(50),
    icon: z.string().max(20).optional(),
    level: z.number().int().optional()
  })
});

module.exports = {
  idParamSchema,
  columnSchema,
  subjectSchema,
  prioritySchema
};
