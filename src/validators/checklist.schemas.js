const { z } = require('zod');

const positiveId = z.coerce.number().int().positive('El ID debe ser un número positivo');
const title = z.string().trim().min(1, 'El título es obligatorio').max(255);
const nullableDateTime = z.iso.datetime({ offset: true }).nullable();

function paramsSchema(fields) {
  return z.object({
    params: z.object({
      boardId: positiveId,
      taskId: positiveId,
      ...fields
    })
  });
}

const taskParamsSchema = paramsSchema({});
const checklistParamsSchema = paramsSchema({ checklistId: positiveId });
const itemParamsSchema = paramsSchema({ checklistId: positiveId, itemId: positiveId });

const createChecklistSchema = z.object({ body: z.object({ title }) });
const updateChecklistSchema = z.object({ body: z.object({ title }) });
const reorderSchema = z.object({
  body: z.object({ position_order: z.number().int().nonnegative() })
});

const createChecklistItemSchema = z.object({
  body: z.object({
    title,
    assignee_id: z.number().int().positive().nullable().optional(),
    due_at: nullableDateTime.optional()
  })
});

const updateChecklistItemSchema = z.object({
  body: z.object({
    title: title.optional(),
    is_completed: z.boolean().optional(),
    assignee_id: z.number().int().positive().nullable().optional(),
    due_at: nullableDateTime.optional()
  }).refine((value) => Object.keys(value).length > 0, {
    message: 'Incluye al menos un cambio'
  })
});

const convertChecklistItemSchema = z.object({
  body: z.object({
    column_id: z.number().int().positive().optional()
  })
});

module.exports = {
  taskParamsSchema,
  checklistParamsSchema,
  itemParamsSchema,
  createChecklistSchema,
  updateChecklistSchema,
  reorderSchema,
  createChecklistItemSchema,
  updateChecklistItemSchema,
  convertChecklistItemSchema
};
