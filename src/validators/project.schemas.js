const { z } = require('zod');

const boardIdSchema = z.object({
  params: z.object({
    boardId: z.coerce.number().int().positive('El tablero no es válido')
  })
});

const listProjectParticipantsSchema = z.object({
  params: boardIdSchema.shape.params,
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().nonnegative().default(0)
  })
});

const nullableShortText = z.string().trim().max(255).nullable();
const nullableDate = z.iso.date().nullable();
const participantId = z.coerce.number().int().positive().nullable();

const updateProjectSchema = z.object({
  params: boardIdSchema.shape.params,
  body: z.object({
    project_name: z.string().trim().min(1, 'Escribe el nombre del proyecto').max(255),
    organization: nullableShortText,
    course: nullableShortText,
    group_name: nullableShortText,
    methodology: z.string().trim().max(100).nullable(),
    project_start: nullableDate,
    project_end: nullableDate,
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'La moneda debe usar tres letras'),
    timezone: z.string().trim().min(1).max(64).refine((value) => {
      try {
        new Intl.DateTimeFormat('es', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'La zona horaria no es válida'),
    work_days: z.array(z.enum([
      'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'
    ])).min(1, 'Selecciona al menos un día laborable').max(7)
      .refine((days) => new Set(days).size === days.length, 'Los días laborables no pueden repetirse'),
    hours_per_workday: z.coerce.number().positive().max(24),
    weekends_non_working: z.boolean(),
    status_snapshot_date: nullableDate,
    status_snapshot_purpose: z.string().trim().max(2000).nullable(),
    project_manager_participant_id: participantId,
    reviewer_participant_id: participantId
  }).strict().superRefine((settings, context) => {
    if (settings.project_start && settings.project_end && settings.project_start > settings.project_end) {
      context.addIssue({
        code: 'custom',
        path: ['project_end'],
        message: 'La fecha final debe ser posterior al inicio'
      });
    }
  })
});

module.exports = {
  boardIdSchema,
  listProjectParticipantsSchema,
  updateProjectSchema
};
