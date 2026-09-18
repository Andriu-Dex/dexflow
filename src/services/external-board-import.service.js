const { ValidationError } = require('../errors/AppError');
const { externalProjectV1Schema } = require('../validators/external-board-import.schemas');

const COLOR_MAP = Object.freeze({
  blue: '#579bfc',
  green: '#00c875',
  yellow: '#fdab3d',
  orange: '#ff9f43',
  red: '#e2445c',
  purple: '#a25ddc',
  pink: '#ff5ac4',
  gray: '#808080',
  grey: '#808080',
  black: '#333333',
  white: '#ffffff'
});

function ensureUnique(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) throw new ValidationError(`${label} contiene identificadores duplicados.`);
    seen.add(value);
  }
}

function ensureReference(reference, allowed, message) {
  if (!allowed.has(reference)) throw new ValidationError(message);
}

function ensureReferences(references, allowed, message) {
  ensureUnique(references, 'Una lista de referencias');
  references.forEach((reference) => ensureReference(reference, allowed, message));
}

function ensureDateOrder(start, end, label) {
  if (start && end && start > end) {
    throw new ValidationError(`${label} tiene una fecha final anterior a la inicial.`);
  }
}

function validateExternalProjectReferences(document) {
  const members = new Set(document.members.map((member) => member.id));
  const labels = new Set(document.labels.map((label) => label.id));
  const customFields = new Set(document.custom_fields.map((field) => field.id));
  const templates = new Set(document.checklist_templates.map((template) => template.id));
  const resources = new Set(document.resource_catalog.map((resource) => resource.id));
  const sprints = new Set(document.sprints.map((sprint) => sprint.id));
  const columns = new Set(document.columns.map((column) => column.id));
  const cardIds = new Set([
    ...document.control_cards.map((card) => card.id),
    ...document.cards.map((card) => card.id)
  ]);
  const workBreakdownCodes = new Set(document.cards.map((card) => card.wbs));

  ensureUnique([...members], 'La lista de participantes');
  ensureUnique([...labels], 'La lista de etiquetas');
  ensureUnique([...customFields], 'La lista de campos personalizados');
  ensureUnique([...templates], 'La lista de plantillas');
  ensureUnique([...resources], 'El catálogo de recursos');
  ensureUnique([...sprints], 'La lista de sprints');
  ensureUnique([...columns], 'La lista de fases');
  ensureUnique([...cardIds], 'La lista de tarjetas');
  ensureUnique([...workBreakdownCodes], 'Los códigos EDT/WBS');

  ensureReference(
    document.board.project_manager_member_id,
    members,
    'El responsable del proyecto no existe en la lista de participantes.'
  );
  ensureReference(
    document.board.teacher_reviewer_member_id,
    members,
    'La persona revisora del proyecto no existe en la lista de participantes.'
  );
  ensureReference(
    document.acceptance_policy.reviewer_member_id,
    members,
    'La política de aceptación hace referencia a una persona inexistente.'
  );
  ensureDateOrder(document.board.project_start, document.board.project_end, 'El proyecto');
  try {
    new Intl.DateTimeFormat('es', { timeZone: document.board.timezone });
  } catch {
    throw new ValidationError('La zona horaria del proyecto no es válida.');
  }

  document.custom_fields.forEach((field) => {
    const supportsOptions = ['select', 'multi_select'].includes(field.type);
    if (field.options && field.options.length === 0) {
      throw new ValidationError(`El campo “${field.name}” contiene una lista de opciones vacía.`);
    }
    if (!supportsOptions && field.options) {
      throw new ValidationError(`El campo “${field.name}” no admite opciones.`);
    }
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      throw new ValidationError(`El campo “${field.name}” tiene límites inválidos.`);
    }
  });

  document.sprints.forEach((sprint) => ensureDateOrder(sprint.start, sprint.end, `El sprint “${sprint.name}”`));
  document.columns.forEach((column) => ensureDateOrder(
    column.start_date,
    column.end_date,
    `La fase “${column.name}”`
  ));

  const validateMemberReferences = (card) => {
    ensureReference(
      card.owner_member_id,
      members,
      `La tarjeta “${card.title}” tiene un responsable inexistente.`
    );
    ensureReferences(
      card.support_member_ids,
      members,
      `La tarjeta “${card.title}” tiene una persona de apoyo inexistente.`
    );
    ensureReferences(
      card.reviewer_member_ids,
      members,
      `La tarjeta “${card.title}” tiene una persona revisora inexistente.`
    );
  };

  document.control_cards.forEach((card) => {
    ensureReference(card.column_id, columns, `La tarjeta “${card.title}” hace referencia a una fase inexistente.`);
    ensureReference(card.sprint_id, sprints, `La tarjeta “${card.title}” hace referencia a un sprint inexistente.`);
    ensureDateOrder(card.start_date, card.end_date, `La tarjeta “${card.title}”`);
    validateMemberReferences(card);
  });

  document.cards.forEach((card) => {
    ensureReference(card.phase_id, columns, `La tarjeta “${card.title}” hace referencia a una fase inexistente.`);
    ensureReferences(card.sprint_ids, sprints, `La tarjeta “${card.title}” hace referencia a un sprint inexistente.`);
    ensureReferences(card.labels, labels, `La tarjeta “${card.title}” hace referencia a una etiqueta inexistente.`);
    ensureReferences(card.resources, resources, `La tarjeta “${card.title}” hace referencia a un recurso inexistente.`);
    ensureReferences(
      card.checklist_template_ids,
      templates,
      `La tarjeta “${card.title}” hace referencia a una plantilla de checklist inexistente.`
    );
    card.dependencies.forEach((dependency) => ensureReference(
      dependency.card_wbs,
      workBreakdownCodes,
      `La tarjeta “${card.title}” hace referencia a una dependencia inexistente.`
    ));
    ensureDateOrder(card.start_date_planned, card.due_date_planned, `La tarjeta “${card.title}”`);
    ensureDateOrder(card.actual_start_date, card.actual_finish_date, `La ejecución de “${card.title}”`);
    validateMemberReferences(card);
  });

  const labelNames = new Set(document.labels.map((label) => label.name));
  const governanceLabel = document.import_rules.governance_reference_behavior.show_label;
  if (!labels.has(governanceLabel) && !labelNames.has(governanceLabel)) {
    throw new ValidationError('La regla de documentos de gobernanza hace referencia a una etiqueta inexistente.');
  }
  document.client_final_deliverables.forEach((deliverable) => {
    ensureReferences(
      deliverable.produced_through_phases,
      columns,
      `El entregable “${deliverable.name}” hace referencia a una fase inexistente.`
    );
    ensureReferences(
      deliverable.related_wbs,
      workBreakdownCodes,
      `El entregable “${deliverable.name}” hace referencia a un código EDT/WBS inexistente.`
    );
  });

  return {
    members,
    labels,
    customFields,
    templates,
    resources,
    sprints,
    columns,
    cardIds,
    workBreakdownCodes
  };
}

function normalizeColor(color) {
  const normalized = String(color).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(normalized)) return normalized;
  return COLOR_MAP[normalized] || '#808080';
}

function normalizeExternalProject(document) {
  const allCards = [
    ...document.control_cards.map((card) => ({
      externalId: card.id,
      source: 'control_card',
      name: card.title,
      phaseId: card.column_id,
      status: card.status,
      type: card.type,
      startDate: card.start_date,
      dueDate: card.end_date,
      sprintIds: [card.sprint_id],
      ownerMemberId: card.owner_member_id
    })),
    ...document.cards.map((card) => ({
      externalId: card.id,
      source: 'project_card',
      name: card.title,
      phaseId: card.phase_id,
      status: card.status,
      type: card.type,
      startDate: card.start_date_planned,
      dueDate: card.due_date_planned,
      sprintIds: card.sprint_ids,
      ownerMemberId: card.owner_member_id
    }))
  ];
  const dependencyCount = document.cards.reduce((total, card) => total + card.dependencies.length, 0);
  const resourceAssignmentCount = document.cards.reduce((total, card) => total + card.resources.length, 0);
  const checklistItemCount = document.control_cards.reduce((total, card) => total + card.checklist.length, 0);
  const attachmentCount = [...document.control_cards, ...document.cards]
    .reduce((total, card) => total + card.attachments.length + (card.links?.length || 0), 0);
  const commentCount = [...document.control_cards, ...document.cards]
    .reduce((total, card) => total + card.comments.length, 0);

  return {
    format: document.schema.name,
    formatVersion: document.schema.version,
    revisionDate: document.revision.date,
    board: {
      externalId: document.board.id,
      name: document.board.name,
      projectName: document.board.project_name,
      organization: document.board.organization,
      timezone: document.board.timezone
    },
    members: document.members.map((member) => ({
      externalId: member.id,
      displayName: member.display_name,
      email: member.email,
      projectRole: member.role
    })),
    phases: document.columns.map((column) => ({
      externalId: column.id,
      name: column.name,
      position: column.order
    })),
    labels: document.labels.map((label) => ({
      externalId: label.id,
      name: label.name,
      sourceColor: label.color,
      color: normalizeColor(label.color)
    })),
    cards: allCards,
    counts: {
      lists: document.columns.length,
      cards: allCards.length,
      labels: document.labels.length,
      membersReferenced: document.members.length,
      checklists: document.control_cards.filter((card) => card.checklist.length > 0).length,
      checklistItems: checklistItemCount,
      comments: commentCount,
      attachmentsReferenced: attachmentCount,
      dependencies: dependencyCount,
      customFields: document.custom_fields.length,
      resources: document.resource_catalog.length,
      resourceAssignments: resourceAssignmentCount,
      sprints: document.sprints.length,
      deliverables: document.cards.filter((card) => card.deliverable.counts_as_deliverable).length,
      controlCards: document.control_cards.length
    }
  };
}

function parseExternalProjectDocument(untrustedDocument) {
  const document = externalProjectV1Schema.parse(untrustedDocument);
  validateExternalProjectReferences(document);
  return { document, normalized: normalizeExternalProject(document) };
}

function getExternalMappingDecisions() {
  return [
    {
      id: 'list_strategy',
      title: 'Organización de las listas',
      description: 'El archivo contiene fases y estados independientes. Debe elegirse cuál de los dos organizará las listas de DexFlow.',
      options: ['Usar fases como listas', 'Usar estados como listas']
    },
    {
      id: 'unmatched_members',
      title: 'Participantes sin cuenta',
      description: 'Los participantes sin correo o sin una cuenta del espacio necesitan conservarse como referencia u omitirse.',
      options: ['Conservar como referencia externa', 'Omitir asignaciones']
    },
    {
      id: 'project_roles',
      title: 'Roles del proyecto',
      description: 'Los roles y permisos del archivo se conservarán como información del proyecto y nunca otorgarán acceso al tablero.',
      options: ['Conservar como roles informativos']
    },
    {
      id: 'checklist_templates',
      title: 'Plantillas de checklist',
      description: 'Debe decidirse si las plantillas se convierten en checklists de cada tarjeta o permanecen como referencias.',
      options: ['Crear checklists', 'Conservar referencias']
    }
  ];
}

module.exports = {
  normalizeColor,
  normalizeExternalProject,
  parseExternalProjectDocument,
  validateExternalProjectReferences,
  getExternalMappingDecisions
};
