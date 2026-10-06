const { z } = require('zod');

const boardIdParamSchema = z.object({
  params: z.object({
    boardId: z.coerce.number().int().positive('El ID del tablero debe ser positivo')
  })
});

const listBoardsSchema = z.object({
  query: z.object({
    archived: z.enum(['all', 'active', 'archived']).default('all'),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().nonnegative().default(0)
  })
});

const createBoardSchema = z.object({
  body: z.object({
    workspace_id: z.coerce.number().int().positive('El espacio de trabajo no es válido'),
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    description: z.string().trim().max(2000).optional().default(''),
    visibility: z.enum(['private', 'workspace', 'public']).optional().default('private')
  })
});

const updateBoardSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    description: z.string().trim().max(2000).optional().default(''),
    visibility: z.enum(['private', 'workspace', 'public'])
  })
});

const duplicateBoardSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
    include_cards: z.boolean().optional().default(true)
  })
});

module.exports = {
  deleteBoardSchema: z.object({
    body: z.object({ confirmation_name: z.string().min(1, 'Escribe el nombre exacto del tablero').max(100) })
  }),
  boardIdParamSchema,
  listBoardsSchema,
  createBoardSchema,
  updateBoardSchema,
  duplicateBoardSchema
};
