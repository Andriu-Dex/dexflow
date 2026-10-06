const { z } = require('zod');
const {
  BOARD_EXPORT_FORMAT,
  BOARD_IMPORT_LIMITS,
  MAX_BOARD_IMPORT_BYTES
} = require('../constants/board-portability');

const externalIdSchema = z.string().regex(
  /^[a-z][a-z0-9_-]{0,63}$/,
  'El identificador portable no es válido'
);
const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'El color no es válido');
const dateTimeSchema = z.iso.datetime({ offset: true });
const nullableDateTimeSchema = dateTimeSchema.nullable();
const nullableReferenceSchema = externalIdSchema.nullable();
const webUrlSchema = z.string().url().max(2048).refine((value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'El enlace externo debe usar HTTP o HTTPS y no incluir credenciales');

function isSafePortableGradient(value) {
  const match = String(value || '').match(
    /^linear-gradient\((\d{1,3})deg,\s*(#[0-9a-fA-F]{6})\s+(\d{1,3})%,\s*(#[0-9a-fA-F]{6})\s+(\d{1,3})%\)$/
  );
  return Boolean(match)
    && Number(match[1]) <= 359
    && Number(match[3]) <= 100
    && Number(match[5]) <= 100;
}

const boardSettingsSchema = z.object({
  subjectLabel: z.string().trim().min(1).max(50).optional().default('Materia'),
  sourceVisibility: z.enum(['private', 'workspace', 'public']),
  backgroundType: z.enum(['default', 'color', 'gradient']),
  backgroundValue: z.string().max(2000).nullable(),
  backgroundOpacity: z.number().int().min(0).max(100),
  colorRulesEnabled: z.boolean(),
  lastView: z.enum(['table', 'kanban', 'map']),
  colorRules: z.array(z.object({
    target: z.string().trim().min(1).max(20),
    columnName: z.string().trim().min(1).max(50),
    valueText: z.string().trim().min(1).max(100),
    color: colorSchema
  }).strict()).max(50)
}).strict().superRefine((settings, context) => {
  const validValue = settings.backgroundType === 'default'
    ? settings.backgroundValue === null
    : settings.backgroundType === 'color'
      ? colorSchema.safeParse(settings.backgroundValue).success
      : isSafePortableGradient(settings.backgroundValue);
  if (!validValue) {
    context.addIssue({
      code: 'custom',
      path: ['backgroundValue'],
      message: 'El fondo portable no es válido'
    });
  }
});

const memberSchema = z.object({
  externalId: externalIdSchema,
  displayName: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(255).nullable()
}).strict();

const catalogSchema = z.object({
  externalId: externalIdSchema,
  name: z.string().trim().min(1).max(100),
  color: colorSchema
}).strict();

const prioritySchema = catalogSchema.extend({
  icon: z.string().max(20),
  level: z.number().int().min(-100000).max(100000)
}).strict();

const labelSchema = catalogSchema.strict();

const attachmentSchema = z.discriminatedUnion('kind', [
  z.object({
    externalId: externalIdSchema,
    kind: z.literal('externalLink'),
    name: z.string().trim().min(1).max(255),
    portable: z.literal(true),
    isCover: z.boolean(),
    url: webUrlSchema
  }).strict(),
  z.object({
    externalId: externalIdSchema,
    kind: z.literal('file'),
    name: z.string().trim().min(1).max(255),
    portable: z.literal(false),
    isCover: z.boolean(),
    mimeType: z.string().trim().min(1).max(255).nullable(),
    sizeBytes: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
    url: z.null()
  }).strict()
]);

const checklistItemSchema = z.object({
  externalId: externalIdSchema,
  name: z.string().trim().min(1).max(255),
  position: z.number().int().nonnegative(),
  completed: z.boolean(),
  dueAt: nullableDateTimeSchema,
  assigneeReferenceId: nullableReferenceSchema
}).strict();

const checklistSchema = z.object({
  externalId: externalIdSchema,
  name: z.string().trim().min(1).max(255),
  position: z.number().int().nonnegative(),
  items: z.array(checklistItemSchema).max(BOARD_IMPORT_LIMITS.checklistItems)
}).strict();

const locationSchema = z.object({
  addressText: z.string().trim().min(1).max(500),
  name: z.string().trim().min(1).max(255).nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable()
}).strict().superRefine((location, context) => {
  if ((location.latitude === null) !== (location.longitude === null)) {
    context.addIssue({
      code: 'custom',
      message: 'La ubicación debe incluir ambas coordenadas o ninguna'
    });
  }
});

const commentSchema = z.object({
  externalId: externalIdSchema,
  content: z.string().trim().min(1).max(10000),
  authorReferenceId: nullableReferenceSchema,
  mentionedMemberReferenceIds: z.array(externalIdSchema).max(100),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema
}).strict().superRefine((comment, context) => {
  if (new Date(comment.updatedAt) < new Date(comment.createdAt)) {
    context.addIssue({
      code: 'custom',
      path: ['updatedAt'],
      message: 'La actualización del comentario precede a su creación'
    });
  }
});

const cardSchema = z.object({
  externalId: externalIdSchema,
  name: z.string().trim().min(1).max(255),
  description: z.string().max(20000),
  position: z.number().int().nonnegative(),
  subjectId: nullableReferenceSchema,
  priorityId: nullableReferenceSchema,
  labelIds: z.array(externalIdSchema).max(BOARD_IMPORT_LIMITS.cardLabels),
  memberReferenceIds: z.array(externalIdSchema).max(BOARD_IMPORT_LIMITS.cardMembers),
  legacyAssignee: z.string().max(255),
  startAt: nullableDateTimeSchema,
  dueAt: nullableDateTimeSchema,
  timezone: z.string().trim().min(1).max(64).nullable(),
  reminderMinutesBefore: z.number().int().min(0).max(525600).nullable(),
  completedAt: nullableDateTimeSchema,
  archivedAt: nullableDateTimeSchema,
  coverColor: colorSchema.nullable(),
  location: locationSchema.nullable(),
  checklists: z.array(checklistSchema).max(BOARD_IMPORT_LIMITS.checklists),
  attachments: z.array(attachmentSchema).max(BOARD_IMPORT_LIMITS.attachments),
  comments: z.array(commentSchema).max(BOARD_IMPORT_LIMITS.comments)
}).strict().superRefine((card, context) => {
  if (card.startAt && card.dueAt && new Date(card.startAt) > new Date(card.dueAt)) {
    context.addIssue({ code: 'custom', path: ['dueAt'], message: 'La fecha de vencimiento precede al inicio' });
  }
  if (card.reminderMinutesBefore !== null && !card.dueAt) {
    context.addIssue({ code: 'custom', path: ['reminderMinutesBefore'], message: 'El recordatorio requiere vencimiento' });
  }
  if (card.timezone) {
    try {
      new Intl.DateTimeFormat('es', { timeZone: card.timezone });
    } catch {
      context.addIssue({ code: 'custom', path: ['timezone'], message: 'La zona horaria no es válida' });
    }
  }
});

const listSchema = z.object({
  externalId: externalIdSchema,
  name: z.string().trim().min(1).max(100),
  color: colorSchema,
  completed: z.boolean(),
  position: z.number().int().nonnegative(),
  cards: z.array(cardSchema).max(BOARD_IMPORT_LIMITS.cards)
}).strict();

const boardExportV1Schema = z.object({
  format: z.literal(BOARD_EXPORT_FORMAT),
  formatVersion: z.literal('1.0'),
  exportedAt: dateTimeSchema,
  timezone: z.string().trim().min(1).max(64),
  application: z.object({
    name: z.string().trim().min(1).max(100),
    version: z.string().trim().min(1).max(50)
  }).strict(),
  board: z.object({
    externalId: externalIdSchema,
    name: z.string().trim().min(1).max(100),
    description: z.string().max(2000),
    sourceCreatedAt: dateTimeSchema,
    settings: boardSettingsSchema,
    members: z.array(memberSchema).max(BOARD_IMPORT_LIMITS.members),
    subjects: z.array(catalogSchema).max(BOARD_IMPORT_LIMITS.subjects),
    priorities: z.array(prioritySchema).max(BOARD_IMPORT_LIMITS.priorities),
    labels: z.array(labelSchema).max(BOARD_IMPORT_LIMITS.labels),
    lists: z.array(listSchema).max(BOARD_IMPORT_LIMITS.lists)
  }).strict()
}).strict();

const boardExportHeaderSchema = z.object({
  format: z.string(),
  formatVersion: z.string()
}).passthrough();

const importRequestSchema = z.object({
  query: z.object({
    workspace_id: z.coerce.number().int().positive('El espacio de trabajo no es válido')
  }),
  body: z.string().min(1, 'El archivo está vacío').max(MAX_BOARD_IMPORT_BYTES)
});

module.exports = {
  boardExportHeaderSchema,
  boardExportV1Schema,
  importRequestSchema,
  isSafePortableGradient,
  webUrlSchema
};
