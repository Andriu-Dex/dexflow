const { z } = require('zod');

const memberIdsSchema = z.array(z.number().int().positive('El responsable no es válido'))
  .max(20, 'Una tarjeta admite hasta 20 responsables')
  .refine((memberIds) => new Set(memberIds).size === memberIds.length, {
    message: 'No repitas responsables'
  });

const taskSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre de la tarea es obligatorio').max(255),
    notes: z.string().optional(),
    due_date: z.string().optional().nullable(),
    assignee: z.string().max(100).optional(),
    member_ids: memberIdsSchema.optional(),
    column_id: z.number().int().positive('La columna es obligatoria'),
    subject_id: z.number().int().positive().optional().nullable(),
    priority_id: z.number().int().positive().optional().nullable(),
    position_order: z.number().int().nonnegative().optional()
  })
});

const reorderTaskSchema = z.object({
  body: z.object({
    column_id: z.number().int().positive(),
    position_order: z.number().int().nonnegative()
  })
});

const subtaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'El título es obligatorio').max(255),
    is_completed: z.boolean().optional(),
    position_order: z.number().int().optional()
  })
});

module.exports = {
  taskSchema,
  reorderTaskSchema,
  subtaskSchema
};
