const { z } = require('zod');

const colorSchema = z.string().regex(
  /^#[0-9a-fA-F]{6}$/,
  'El color debe usar el formato hexadecimal #RRGGBB'
);

const idParamSchema = z.object({
  params: z.object({
    id: z.coerce.number().int().positive('El ID debe ser un número positivo'),
    boardId: z.coerce.number().int().positive('El ID del tablero debe ser positivo').optional()
  })
});

const boardContextSchema = z.object({
  params: z.object({
    boardId: z.coerce.number().int().positive('El ID del tablero debe ser positivo').optional()
  })
});

const columnSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: colorSchema,
    is_done: z.boolean().optional(),
    position_order: z.number().int().optional()
  })
});

const subjectSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: colorSchema
  })
});

const labelSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: colorSchema
  })
});

const prioritySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    color: colorSchema,
    icon: z.string().max(20).optional(),
    level: z.number().int().optional()
  })
});

module.exports = {
  idParamSchema,
  boardContextSchema,
  columnSchema,
  subjectSchema,
  labelSchema,
  prioritySchema
};
