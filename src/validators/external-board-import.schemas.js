const { z } = require('zod');
const {
  BOARD_IMPORT_LIMITS,
  EXTERNAL_PROJECT_FORMAT,
  EXTERNAL_PROJECT_VERSION
} = require('../constants/board-portability');

const identifierSchema = z.string().regex(
  /^[A-Za-z][A-Za-z0-9._-]{0,99}$/,
  'El identificador externo no es válido'
);
const shortTextSchema = z.string().trim().min(1).max(255);
const longTextSchema = z.string().max(20000);
const nullableTextSchema = z.string().max(20000).nullable();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe usar el formato AAAA-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'La fecha no es válida');
const nullableDateSchema = dateSchema.nullable();
const stringListSchema = z.array(z.string().max(1000)).max(1000);
const identifierListSchema = z.array(identifierSchema).max(1000);
const nullableNumberSchema = z.number().finite().nullable();
const sourceDateTimeSchema = z.union([z.iso.datetime({ offset: true }), dateSchema]);
const webUrlSchema = z.string().url().max(2048).refine((value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'El enlace debe usar HTTP o HTTPS y no incluir credenciales');
const externalAttachmentSchema = z.object({
  name: shortTextSchema,
  url: webUrlSchema.nullable(),
  mime_type: z.string().max(255).optional(),
  size_bytes: z.number().int().nonnegative().optional()
}).strict();
const externalLinkSchema = z.union([
  webUrlSchema.transform((url) => ({ name: url, url })),
  z.object({ name: shortTextSchema, url: webUrlSchema }).strict()
]);
const externalCommentSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  author_member_id: identifierSchema.nullable().optional(),
  created_at: sourceDateTimeSchema.optional()
}).strict();

const memberSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  display_name: shortTextSchema,
  email: z.string().trim().toLowerCase().email().max(255).nullable(),
  email_status: z.string().max(100),
  role: z.string().max(100),
  permissions: stringListSchema,
  can_be_assigned_tasks: z.boolean()
}).strict();

const labelSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  color: z.string().trim().min(1).max(50),
  category: z.string().trim().min(1).max(100)
}).strict();

const customFieldSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  type: z.enum(['text', 'number', 'date', 'select', 'multi_select', 'currency', 'member', 'members']),
  required: z.boolean().optional(),
  options: z.array(z.string().max(255)).max(100).optional(),
  default: z.union([z.string().max(1000), z.number().finite(), z.boolean(), z.null()]).optional(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional()
}).strict();

const checklistTemplateSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  items: z.array(shortTextSchema).max(500)
}).strict();

const resourceSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  type: z.string().trim().min(1).max(100),
  cost_model: z.string().trim().min(1).max(100),
  critical_dependency: z.boolean().optional()
}).strict();

const sprintSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  start: dateSchema,
  end: dateSchema,
  report_date: dateSchema,
  type: z.string().trim().min(1).max(100),
  deliverable: longTextSchema,
  status: z.string().trim().min(1).max(100)
}).strict();

const columnSchema = z.object({
  id: identifierSchema,
  order: z.number().int().nonnegative(),
  name: shortTextSchema,
  type: z.string().trim().min(1).max(100),
  description: longTextSchema.optional(),
  start_date: dateSchema.optional(),
  end_date: dateSchema.optional(),
  phase_deliverable: longTextSchema.optional(),
  phase_result_classification: z.string().max(100).optional(),
  note: longTextSchema.optional()
}).strict();

const checklistEntrySchema = z.object({
  item: shortTextSchema,
  done: z.boolean()
}).strict();

const controlCardSchema = z.object({
  id: identifierSchema,
  order: z.number().int().nonnegative(),
  title: shortTextSchema,
  column_id: identifierSchema,
  type: z.string().trim().min(1).max(100),
  sprint_id: identifierSchema,
  status: z.string().trim().min(1).max(100),
  start_date: dateSchema,
  end_date: dateSchema,
  report_date: dateSchema,
  owner_member_id: identifierSchema,
  support_member_ids: identifierListSchema,
  reviewer_member_ids: identifierListSchema,
  deliverable: longTextSchema,
  acceptance_status: z.string().trim().min(1).max(100),
  checklist: z.array(checklistEntrySchema).max(500),
  attachments: z.array(externalAttachmentSchema).max(BOARD_IMPORT_LIMITS.attachments),
  comments: z.array(externalCommentSchema).max(BOARD_IMPORT_LIMITS.comments)
}).strict();

const dependencySchema = z.object({
  card_wbs: z.string().trim().min(1).max(100),
  relationship: z.enum(['finish_to_start'])
}).strict();

const deliverableSchema = z.object({
  name: z.string().max(2000).nullable(),
  required: z.boolean(),
  classification: z.string().trim().min(1).max(100),
  counts_as_deliverable: z.boolean(),
  acceptance_status: z.string().trim().min(1).max(100),
  accepted: z.boolean().nullable(),
  reviewed_by: identifierSchema.nullable(),
  reviewed_at: z.union([z.iso.datetime({ offset: true }), dateSchema]).nullable(),
  review_comments: nullableTextSchema
}).strict();

const financialSchema = z.object({
  planned_cost_usd: nullableNumberSchema,
  actual_cost_usd: nullableNumberSchema,
  cost_variance_usd: nullableNumberSchema,
  payment_status: z.string().max(100)
}).strict();

const qualitySchema = z.object({
  definition_of_done: stringListSchema,
  teacher_acceptance_required: z.boolean()
}).strict();

const projectCardSchema = z.object({
  id: identifierSchema,
  order: z.number().int().nonnegative(),
  wbs: z.string().trim().min(1).max(100),
  baseline_task_name: shortTextSchema,
  title: shortTextSchema,
  phase_id: identifierSchema,
  sprint_ids: identifierListSchema,
  type: z.string().trim().min(1).max(100),
  status: z.string().trim().min(1).max(100),
  status_snapshot_date: dateSchema,
  status_verified: z.boolean(),
  status_note: longTextSchema,
  start_date_planned: dateSchema,
  due_date_planned: dateSchema,
  duration_workdays: z.number().finite().nonnegative(),
  actual_start_date: nullableDateSchema,
  actual_finish_date: nullableDateSchema,
  progress_percent: z.number().finite().min(0).max(100).nullable(),
  execution_mode: z.string().trim().min(1).max(100),
  dependencies: z.array(dependencySchema).max(BOARD_IMPORT_LIMITS.cards),
  owner_member_id: identifierSchema,
  support_member_ids: identifierListSchema,
  reviewer_member_ids: identifierListSchema,
  description: longTextSchema,
  deliverable: deliverableSchema,
  evidence_required: stringListSchema,
  attachments: z.array(externalAttachmentSchema).max(BOARD_IMPORT_LIMITS.attachments),
  links: z.array(externalLinkSchema).max(BOARD_IMPORT_LIMITS.attachments),
  comments: z.array(externalCommentSchema).max(BOARD_IMPORT_LIMITS.comments),
  labels: identifierListSchema,
  resources: identifierListSchema,
  financial: financialSchema,
  quality: qualitySchema,
  checklist_template_ids: identifierListSchema,
  counts_in_progress_metrics: z.boolean(),
  source_correction: longTextSchema.optional(),
  milestone_evidence: stringListSchema.optional()
}).strict();

const classificationSchema = z.object({
  id: identifierSchema,
  name: shortTextSchema,
  classification: z.string().trim().min(1).max(100),
  counts_as_deliverable: z.boolean(),
  counts_in_progress_metrics: z.boolean(),
  duration_workdays: z.number().finite().nonnegative(),
  kanban_role: z.string().max(100),
  note: longTextSchema
}).strict();

const externalProjectV1Schema = z.object({
  schema: z.object({
    name: z.literal(EXTERNAL_PROJECT_FORMAT),
    version: z.literal(EXTERNAL_PROJECT_VERSION),
    format: z.string().max(100),
    description: longTextSchema
  }).strict(),
  import_notes: stringListSchema,
  board: z.object({
    id: identifierSchema,
    name: shortTextSchema,
    project_name: shortTextSchema,
    organization: z.string().max(255),
    course: z.string().max(255),
    group: z.string().max(255),
    methodology: z.string().max(100),
    project_manager_member_id: identifierSchema,
    teacher_reviewer_member_id: identifierSchema,
    project_start: dateSchema,
    project_end: dateSchema,
    currency: z.string().trim().min(1).max(10),
    timezone: z.string().trim().min(1).max(64),
    working_calendar: z.object({
      work_days: z.array(z.string().max(20)).min(1).max(7),
      hours_per_workday: z.number().finite().positive().max(24),
      weekends_non_working: z.boolean()
    }).strict(),
    database: z.object({
      technology: z.string().max(100),
      deployment: z.string().max(100),
      license_cost: z.number().finite().nonnegative()
    }).strict(),
    ai_service: z.object({
      provider: z.string().max(100),
      usage: longTextSchema,
      critical_dependency: z.boolean()
    }).strict(),
    status_snapshot: z.object({ date: dateSchema, purpose: longTextSchema }).strict()
  }).strict(),
  members: z.array(memberSchema).max(BOARD_IMPORT_LIMITS.members),
  labels: z.array(labelSchema).max(BOARD_IMPORT_LIMITS.labels),
  custom_fields: z.array(customFieldSchema).max(100),
  checklist_templates: z.array(checklistTemplateSchema).max(500),
  acceptance_policy: z.object({
    team_completion_is_not_teacher_acceptance: z.boolean(),
    default_acceptance_status: z.string().max(100),
    reviewer_member_id: identifierSchema,
    rules: stringListSchema
  }).strict(),
  evidence_policy: z.object({
    completed_cards_must_have_evidence: z.boolean(),
    allowed_types: stringListSchema,
    minimum_rule: longTextSchema
  }).strict(),
  change_control: z.object({ enabled: z.boolean(), fields: stringListSchema }).strict(),
  financial_tracking: z.object({
    enabled: z.boolean(),
    currency: z.string().max(10),
    sprint_fields: stringListSchema,
    sprint_1_direct_disbursement_snapshot: z.object({
      planned_or_incurred_external_direct_cost_usd: z.number().finite(),
      actual_external_direct_cost_usd: z.number().finite(),
      overcost_usd: z.number().finite(),
      amount_paid_usd: z.number().finite(),
      pending_payments_usd: z.number().finite(),
      note: longTextSchema
    }).strict()
  }).strict(),
  resource_catalog: z.array(resourceSchema).max(1000),
  sprints: z.array(sprintSchema).max(1000),
  columns: z.array(columnSchema).max(BOARD_IMPORT_LIMITS.lists),
  control_cards: z.array(controlCardSchema).max(BOARD_IMPORT_LIMITS.cards),
  cards: z.array(projectCardSchema).max(BOARD_IMPORT_LIMITS.cards),
  views_recommended: z.array(z.object({
    name: shortTextSchema,
    group_by: z.string().max(100).optional(),
    primary: z.boolean().optional(),
    filter: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    date_fields: stringListSchema.optional()
  }).strict()).max(100),
  automation_rules_recommended: z.array(z.object({
    name: shortTextSchema,
    trigger: longTextSchema,
    condition: longTextSchema,
    action: longTextSchema
  }).strict()).max(100),
  revision: z.object({
    version: z.string().max(50),
    date: dateSchema,
    reason: longTextSchema,
    changes: stringListSchema
  }).strict(),
  deliverable_model: z.object({
    governance_artifact: z.object({ counts_as_deliverable: z.boolean(), description: longTextSchema }).strict(),
    activity_deliverable: z.object({ counts_as_deliverable: z.boolean(), description: longTextSchema }).strict(),
    phase_result: z.object({ counts_as_separate_deliverable: z.boolean(), description: longTextSchema }).strict(),
    milestone: z.object({ counts_as_deliverable: z.boolean(), description: longTextSchema }).strict(),
    client_final_deliverable: z.object({ counts_as_deliverable: z.boolean(), description: longTextSchema }).strict()
  }).strict(),
  governance_artifacts: z.array(classificationSchema).max(1000),
  client_final_deliverables: z.array(z.object({
    id: identifierSchema,
    name: shortTextSchema,
    classification: z.string().max(100),
    counts_as_deliverable: z.boolean(),
    produced_through_phases: identifierListSchema,
    related_wbs: z.array(z.string().max(100)).max(1000)
  }).strict()).max(1000),
  import_rules: z.object({
    create_columns_from: z.string().max(100),
    create_project_cards_from: z.string().max(100),
    create_control_cards_from: z.string().max(100),
    governance_reference_behavior: z.object({
      create_as_card: z.boolean(),
      place_in_phase: z.boolean(),
      count_as_deliverable: z.boolean(),
      count_in_progress: z.boolean(),
      show_label: shortTextSchema
    }).strict(),
    milestone_behavior: z.object({
      create_as_card: z.boolean(),
      count_as_deliverable: z.boolean(),
      duration_days: z.number().finite().nonnegative()
    }).strict(),
    activity_behavior: z.object({
      create_as_card: z.boolean(),
      require_deliverable: z.boolean(),
      require_evidence_on_completion: z.boolean()
    }).strict()
  }).strict(),
  validation_summary: z.object({
    project_cards_total: z.number().int().nonnegative(),
    activity_deliverables_total: z.number().int().nonnegative(),
    milestones_total: z.number().int().nonnegative(),
    governance_reference_cards_total: z.number().int().nonnegative(),
    final_client_deliverables_total: z.number().int().nonnegative(),
    business_case_counted_as_deliverable: z.boolean(),
    project_charter_counted_as_deliverable: z.boolean(),
    commitment_record_counted_as_deliverable: z.boolean(),
    milestones_counted_as_deliverables: z.boolean(),
    all_regular_activities_have_deliverable: z.boolean()
  }).strict(),
  source_alignment_note: longTextSchema
}).strict();

const externalProjectHeaderSchema = z.object({
  schema: z.object({
    name: z.string(),
    version: z.string()
  }).passthrough()
}).passthrough();

module.exports = {
  externalProjectHeaderSchema,
  externalProjectV1Schema
};
