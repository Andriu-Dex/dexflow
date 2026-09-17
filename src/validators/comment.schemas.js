const { z } = require('zod');

const positiveId = z.coerce.number().int().positive('El ID debe ser un número positivo');
const mentionedUserIds = z.array(z.number().int().positive('La mención no es válida'))
  .max(20, 'Un comentario admite hasta 20 menciones')
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'No repitas menciones'
  });

const taskParams = {
  boardId: positiveId,
  taskId: positiveId
};

const commentParams = {
  ...taskParams,
  commentId: positiveId
};

const timelineSchema = z.object({
  params: z.object(taskParams),
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().nonnegative().default(0)
  })
});

const taskParamsSchema = z.object({ params: z.object(taskParams) });
const commentParamsSchema = z.object({ params: z.object(commentParams) });

const commentBodySchema = z.object({
  body: z.object({
    content: z.string().trim().min(1, 'El comentario no puede estar vacío').max(
      10000,
      'El comentario admite hasta 10000 caracteres'
    ),
    mentioned_user_ids: mentionedUserIds.default([])
  })
});

module.exports = {
  timelineSchema,
  taskParamsSchema,
  commentParamsSchema,
  commentBodySchema
};
