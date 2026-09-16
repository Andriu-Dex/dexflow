const { z } = require('zod');

const boardIdParams = {
  boardId: z.coerce.number().int().positive('El ID del tablero debe ser positivo')
};

const memberIdParams = {
  ...boardIdParams,
  memberId: z.coerce.number().int().positive('El miembro no es válido')
};

const listMembersSchema = z.object({
  params: z.object(boardIdParams),
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().nonnegative().default(0)
  })
});

const boardIdSchema = z.object({
  params: z.object(boardIdParams)
});

const memberIdSchema = z.object({
  params: z.object(memberIdParams)
});

const updateMemberRoleSchema = z.object({
  params: z.object(memberIdParams),
  body: z.object({
    role: z.enum(['admin', 'member', 'viewer'], {
      error: 'Selecciona un rol válido'
    })
  })
});

module.exports = {
  listMembersSchema,
  boardIdSchema,
  memberIdSchema,
  updateMemberRoleSchema
};
