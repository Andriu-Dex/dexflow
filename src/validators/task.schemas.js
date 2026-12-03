const { z } = require('zod');

const memberIdsSchema = z.array(z.number().int().positive('El responsable no es válido'))
  .max(20, 'Una tarjeta admite hasta 20 responsables')
  .refine((memberIds) => new Set(memberIds).size === memberIds.length, {
    message: 'No repitas responsables'
  });

const labelIdsSchema = z.array(z.number().int().positive('La etiqueta no es válida'))
  .max(20, 'Una tarjeta admite hasta 20 etiquetas')
  .refine((labelIds) => new Set(labelIds).size === labelIds.length, {
    message: 'No repitas etiquetas'
  });

const nullableDateTimeSchema = z.iso.datetime({ offset: true }).nullable().optional();
const nullableCoverColorSchema = z.string().regex(
  /^#[0-9a-fA-F]{6}$/,
  'El color de portada debe usar el formato hexadecimal #RRGGBB'
).nullable().optional();

const timezoneSchema = z.string().trim().min(1).max(64).refine((timezone) => {
  try {
    new Intl.DateTimeFormat('es', { timeZone: timezone });
    return true;
  } catch (error) {
    return false;
  }
}, 'La zona horaria no es válida');

const taskSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'El nombre de la tarea es obligatorio').max(255),
    notes: z.string().max(20000).optional(),
    description: z.string().max(20000, 'La descripción admite hasta 20000 caracteres').optional(),
    due_date: z.string().optional().nullable(),
    start_at: nullableDateTimeSchema,
    due_at: nullableDateTimeSchema,
    timezone: timezoneSchema.nullable().optional(),
    reminder_minutes_before: z.number().int().min(0).max(525600).nullable().optional(),
    is_completed: z.boolean().optional(),
    cover_color: nullableCoverColorSchema,
    assignee: z.string().max(255).optional(),
    member_ids: memberIdsSchema.optional(),
    label_ids: labelIdsSchema.optional(),
    column_id: z.number().int().positive('La columna es obligatoria'),
    subject_id: z.number().int().positive().optional().nullable(),
    priority_id: z.number().int().positive().optional().nullable(),
    position_order: z.number().int().nonnegative().optional()
  }).superRefine((value, context) => {
    if (value.start_at && value.due_at && new Date(value.start_at) > new Date(value.due_at)) {
      context.addIssue({
        code: 'custom',
        path: ['due_at'],
        message: 'El vencimiento debe ser posterior al inicio'
      });
    }
    if (value.reminder_minutes_before !== null
      && value.reminder_minutes_before !== undefined
      && !value.due_at) {
      context.addIssue({
        code: 'custom',
        path: ['reminder_minutes_before'],
        message: 'El recordatorio requiere una fecha de vencimiento'
      });
    }
  })
});

const reorderTaskSchema = z.object({
  body: z.object({
    column_id: z.number().int().positive(),
    position_order: z.number().int().nonnegative()
  })
});

const transferTaskSchema = z.object({
  body: z.object({
    destination_board_id: z.number().int().positive('El tablero de destino no es válido'),
    destination_column_id: z.number().int().positive('La lista de destino no es válida'),
    name: z.string().trim().min(1, 'El nombre no puede estar vacío').max(255).optional()
  })
});

const archivedTasksSchema = z.object({
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0)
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
  personalTasksSchema: z.object({ query: z.object({
    offset: z.coerce.number().int().min(0).max(2147483647).default(0),
    search: z.string().trim().max(120).default(''),
    status: z.enum(['pending', 'completed', 'all']).default('pending')
  }) }),
  taskSchema,
  reorderTaskSchema,
  transferTaskSchema,
  archivedTasksSchema,
  subtaskSchema
};
