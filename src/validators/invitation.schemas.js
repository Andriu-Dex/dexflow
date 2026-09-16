const { z } = require('zod');

const boardIdParams = {
  boardId: z.coerce.number().int().positive('El ID del tablero debe ser positivo')
};

const invitationIdParams = {
  ...boardIdParams,
  invitationId: z.coerce.number().int().positive('La invitación no es válida')
};

const listInvitationsSchema = z.object({
  params: z.object(boardIdParams),
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().nonnegative().default(0)
  })
});

const createInvitationSchema = z.object({
  params: z.object(boardIdParams),
  body: z.object({
    delivery_method: z.enum(['email', 'link']).optional(),
    email: z.string().trim().email('Correo electrónico inválido').max(255).toLowerCase().optional(),
    role: z.enum(['admin', 'member', 'viewer'], {
      error: 'Selecciona un rol válido'
    }),
    expires_in_days: z.coerce.number().int().refine(
      (value) => [1, 7, 30].includes(value),
      'Selecciona un vencimiento válido'
    ).default(7)
  }).superRefine((input, context) => {
    const deliveryMethod = input.delivery_method || (input.email ? 'email' : 'link');
    if (deliveryMethod === 'email' && !input.email) {
      context.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'El correo electrónico es obligatorio para enviar la invitación'
      });
    }
    if (deliveryMethod === 'link' && input.email) {
      context.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'Un enlace compartible no debe estar asociado a un correo'
      });
    }
  }).transform((input) => ({
    ...input,
    delivery_method: input.delivery_method || (input.email ? 'email' : 'link')
  }))
});

const invitationIdSchema = z.object({
  params: z.object(invitationIdParams)
});

const resendInvitationSchema = z.object({
  params: z.object(invitationIdParams),
  body: z.object({
    expires_in_days: z.coerce.number().int().refine(
      (value) => [1, 7, 30].includes(value),
      'Selecciona un vencimiento válido'
    ).default(7)
  })
});

const acceptInvitationSchema = z.object({
  body: z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/i, 'El enlace de invitación no es válido')
  })
});

module.exports = {
  listInvitationsSchema,
  createInvitationSchema,
  invitationIdSchema,
  resendInvitationSchema,
  acceptInvitationSchema
};
