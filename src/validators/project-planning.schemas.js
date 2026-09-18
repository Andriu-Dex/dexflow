const { z } = require('zod');

const dateSchema = z.iso.date();
const nullableText = (maximum) => z.string().trim().max(maximum).nullable();
const boardParams = z.object({
  boardId: z.coerce.number().int().positive('El tablero no es válido')
});
const sprintParams = boardParams.extend({
  sprintId: z.coerce.number().int().positive('El sprint no es válido')
});
const taskParams = boardParams.extend({
  id: z.coerce.number().int().positive('La tarjeta no es válida')
});

const sprintBody = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del sprint').max(255),
  start_date: dateSchema,
  end_date: dateSchema,
  report_date: dateSchema,
  sprint_type: z.string().trim().min(1).max(100),
  report_name: z.string().trim().min(1).max(2000),
  status: z.enum(['planned', 'active', 'in_review', 'completed', 'cancelled'])
}).strict().superRefine((sprint, context) => {
  if (sprint.end_date < sprint.start_date) {
    context.addIssue({
      code: 'custom',
      path: ['end_date'],
      message: 'La fecha final debe ser posterior al inicio'
    });
  }
});

const deliverableSchema = z.object({
  title: nullableText(2000),
  is_required: z.boolean(),
  classification: z.string().trim().min(1).max(100),
  counts_as_deliverable: z.boolean(),
  evidence_required: z.array(z.string().trim().min(1).max(1000)).max(100)
    .refine((items) => new Set(items.map((item) => item.toLocaleLowerCase('es'))).size === items.length, {
      message: 'Las evidencias requeridas no pueden repetirse'
    }),
  acceptance_status: z.enum([
    'not_applicable', 'pending_review', 'accepted', 'rejected', 'changes_requested'
  ]),
  reviewer_participant_id: z.coerce.number().int().positive().nullable(),
  reviewed_at: z.iso.datetime({ offset: true }).nullable(),
  review_comments: nullableText(10000)
}).strict().superRefine((deliverable, context) => {
  if (deliverable.is_required && !deliverable.title) {
    context.addIssue({ code: 'custom', path: ['title'], message: 'Escribe el entregable requerido' });
  }
  if (['accepted', 'rejected', 'changes_requested'].includes(deliverable.acceptance_status)) {
    if (!deliverable.reviewer_participant_id) {
      context.addIssue({ code: 'custom', path: ['reviewer_participant_id'], message: 'Selecciona quién realizó la revisión' });
    }
    if (!deliverable.reviewed_at) {
      context.addIssue({ code: 'custom', path: ['reviewed_at'], message: 'Registra la fecha de revisión' });
    }
  }
});

const cardPlanningBody = z.object({
  card_type: z.enum(['activity', 'milestone', 'governance_reference', 'sprint_control']),
  sprint_ids: z.array(z.coerce.number().int().positive()).max(50)
    .refine((ids) => new Set(ids).size === ids.length, 'Los sprints no pueden repetirse'),
  deliverable: deliverableSchema.nullable()
}).strict();

module.exports = {
  listSprintsSchema: z.object({ params: boardParams }),
  createSprintSchema: z.object({ params: boardParams, body: sprintBody }),
  updateSprintSchema: z.object({ params: sprintParams, body: sprintBody }),
  deleteSprintSchema: z.object({ params: sprintParams }),
  getCardPlanningSchema: z.object({ params: taskParams }),
  updateCardPlanningSchema: z.object({ params: taskParams, body: cardPlanningBody })
};
