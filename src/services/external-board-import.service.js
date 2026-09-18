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
  cyan: '#00d2d3',
  dark_green: '#00854a',
  light_gray: '#b2bec3',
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

function ensureAcyclicDependencies(cards) {
  const successorsByPredecessor = new Map(cards.map((card) => [card.wbs, []]));
  cards.forEach((card) => {
    ensureUnique(card.dependencies.map((dependency) => dependency.card_wbs), `Las dependencias de “${card.title}”`);
    card.dependencies.forEach((dependency) => {
      if (dependency.card_wbs === card.wbs) {
        throw new ValidationError(`La tarjeta “${card.title}” no puede depender de sí misma.`);
      }
      successorsByPredecessor.get(dependency.card_wbs).push(card.wbs);
    });
  });
  const visiting = new Set();
  const visited = new Set();
  function visit(workBreakdownCode) {
    if (visiting.has(workBreakdownCode)) {
      throw new ValidationError('Las dependencias entre tarjetas contienen un ciclo.');
    }
    if (visited.has(workBreakdownCode)) return;
    visiting.add(workBreakdownCode);
    successorsByPredecessor.get(workBreakdownCode).forEach(visit);
    visiting.delete(workBreakdownCode);
    visited.add(workBreakdownCode);
  }
  cards.forEach((card) => visit(card.wbs));
}

function validateExternalProjectReferences(document) {
  const memberIds = document.members.map((member) => member.id);
  const labelIds = document.labels.map((label) => label.id);
  const customFieldIds = document.custom_fields.map((field) => field.id);
  const templateIds = document.checklist_templates.map((template) => template.id);
  const resourceIds = document.resource_catalog.map((resource) => resource.id);
  const sprintIds = document.sprints.map((sprint) => sprint.id);
  const columnIds = document.columns.map((column) => column.id);
  const allCardIds = [
    ...document.control_cards.map((card) => card.id),
    ...document.cards.map((card) => card.id)
  ];
  const allWorkBreakdownCodes = document.cards.map((card) => card.wbs);

  ensureUnique(memberIds, 'La lista de participantes');
  ensureUnique(labelIds, 'La lista de etiquetas');
  ensureUnique(customFieldIds, 'La lista de campos personalizados');
  ensureUnique(templateIds, 'La lista de plantillas');
  ensureUnique(resourceIds, 'El catálogo de recursos');
  ensureUnique(sprintIds, 'La lista de sprints');
  ensureUnique(columnIds, 'La lista de fases');
  ensureUnique(allCardIds, 'La lista de tarjetas');
  ensureUnique(allWorkBreakdownCodes, 'Los códigos EDT/WBS');

  const members = new Set(memberIds);
  const labels = new Set(labelIds);
  const customFields = new Set(customFieldIds);
  const templates = new Set(templateIds);
  const resources = new Set(resourceIds);
  const sprints = new Set(sprintIds);
  const columns = new Set(columnIds);
  const cardIds = new Set(allCardIds);
  const workBreakdownCodes = new Set(allWorkBreakdownCodes);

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
    if (card.deliverable.reviewed_by) {
      ensureReference(
        card.deliverable.reviewed_by,
        members,
        `El entregable de “${card.title}” tiene una persona revisora inexistente.`
      );
    }
    card.comments.forEach((comment) => {
      if (comment.author_member_id) {
        ensureReference(comment.author_member_id, members, `Un comentario de “${card.title}” tiene un autor inexistente.`);
      }
    });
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
    card.comments.forEach((comment) => {
      if (comment.author_member_id) {
        ensureReference(comment.author_member_id, members, `Un comentario de “${card.title}” tiene un autor inexistente.`);
      }
    });
  });
  ensureAcyclicDependencies(document.cards);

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

function toSourceDateTime(value, endOfDay = false) {
  if (!value) return null;
  if (value.includes('T')) return value;
  return `${value}T${endOfDay ? '23:59:59.000' : '00:00:00.000'}Z`;
}

function truncate(value, maximum) {
  return String(value || '').slice(0, maximum);
}

function normalizeResourceType(resourceType) {
  return ({
    technology: 'software',
    external_service: 'service',
    infrastructure: 'hardware',
    equipment: 'hardware',
    operational: 'economic'
  })[resourceType] || 'service';
}

function normalizePaymentStatus(status) {
  if (['pending', 'partial', 'paid', 'not_applicable'].includes(status)) return status;
  return status === 'not_applicable_or_not_recorded' ? 'not_applicable' : 'not_recorded';
}

function normalizeProjectView(view) {
  if (view.group_by === 'phase_id') return { kind: 'phase', value: null };
  if (view.filter?.sprint_id) return { kind: 'sprint', value: view.filter.sprint_id };
  if (view.filter?.['deliverable.classification']) return { kind: 'deliverable', value: view.filter['deliverable.classification'] };
  if (view.filter?.['deliverable.acceptance_status']) return { kind: 'review', value: view.filter['deliverable.acceptance_status'] };
  if (view.filter?.status) return { kind: 'status', value: view.filter.status };
  if (view.filter?.type) return { kind: 'card_type', value: view.filter.type };
  return { kind: 'calendar', value: null };
}

function buildExternalImportWarnings(document) {
  const warnings = [
    'Las fases se crearán como listas y el estado de cada tarjeta se conservará como etiqueta.',
    'Los participantes y roles del proyecto se conservarán como referencias; solo las cuentas existentes recibirán acceso como miembros.',
    'Los permisos declarados en el archivo no se importarán ni modificarán permisos de DexFlow.'
  ];
  if (document.automation_rules_recommended.length > 0) {
    warnings.push(`${document.automation_rules_recommended.length} automatización(es) recomendada(s) no se activarán ni importarán.`);
  }
  return warnings;
}

function buildNativeImportDocument(document) {
  const orderedColumns = [...document.columns].sort((left, right) => left.order - right.order);
  const columnReferenceIds = new Map(
    orderedColumns.map((column, index) => [column.id, `list_${index + 1}`])
  );
  const membersWithEmail = document.members.filter((member) => member.email);
  const memberReferenceIds = new Map(
    membersWithEmail.map((member, index) => [member.id, `member_${index + 1}`])
  );
  const membersById = new Map(document.members.map((member) => [member.id, member]));

  const portableLabels = [];
  const labelReferenceIds = new Map();
  document.labels.forEach((label) => {
    const externalId = `label_${portableLabels.length + 1}`;
    labelReferenceIds.set(label.id, externalId);
    portableLabels.push({
      externalId,
      name: truncate(label.name, 100),
      color: normalizeColor(label.color)
    });
  });
  const statusLabelIds = new Map();
  const cardsFromSource = [...document.control_cards, ...document.cards];
  [...new Set(cardsFromSource.map((card) => card.status))].forEach((status) => {
    const sourceLabel = document.labels.find((label) => label.id === `label_${status}`);
    if (sourceLabel) {
      statusLabelIds.set(status, labelReferenceIds.get(sourceLabel.id));
      return;
    }
    const externalId = `label_${portableLabels.length + 1}`;
    portableLabels.push({
      externalId,
      name: truncate(status.replaceAll('_', ' ').toLocaleUpperCase('es'), 100),
      color: status === 'completed' ? '#00c875' : status === 'blocked' ? '#e2445c' : '#808080'
    });
    statusLabelIds.set(status, externalId);
  });

  let cardSequence = 0;
  let checklistSequence = 0;
  let checklistItemSequence = 0;
  let attachmentSequence = 0;
  let commentSequence = 0;
  let nonPortableFiles = 0;
  const cardAssignments = [];
  const cardCustomFieldValues = [];
  const cardPlanning = [];
  const externalIdByWorkBreakdownCode = new Map(document.cards.map((card) => [card.wbs, card.id]));
  const portableIdBySourceCardId = new Map();
  const customFieldIds = new Set(document.custom_fields.map((field) => field.id));

  function addCustomFieldValue(cardExternalId, fieldExternalId, value) {
    if (!customFieldIds.has(fieldExternalId) || value === null || value === undefined) return;
    cardCustomFieldValues.push({ cardExternalId, fieldExternalId, value });
  }

  function collectCustomFieldValues(card, cardExternalId, isControlCard) {
    const sprintIds = isControlCard ? [card.sprint_id] : card.sprint_ids;
    addCustomFieldValue(cardExternalId, 'cf_sprint', sprintIds);
    addCustomFieldValue(cardExternalId, 'cf_planned_start', isControlCard ? card.start_date : card.start_date_planned);
    addCustomFieldValue(cardExternalId, 'cf_planned_due', isControlCard ? card.end_date : card.due_date_planned);
    addCustomFieldValue(cardExternalId, 'cf_owner', card.owner_member_id);
    addCustomFieldValue(cardExternalId, 'cf_support', card.support_member_ids);
    addCustomFieldValue(cardExternalId, 'cf_deliverable', card.deliverable?.name ?? card.deliverable);
    addCustomFieldValue(cardExternalId, 'cf_acceptance', card.deliverable?.acceptance_status ?? card.acceptance_status);
    if (isControlCard) return;
    addCustomFieldValue(cardExternalId, 'cf_wbs', card.wbs);
    addCustomFieldValue(cardExternalId, 'cf_duration', card.duration_workdays);
    addCustomFieldValue(cardExternalId, 'cf_execution', card.execution_mode);
    addCustomFieldValue(cardExternalId, 'cf_progress', card.progress_percent);
    addCustomFieldValue(cardExternalId, 'cf_planned_cost', card.financial.planned_cost_usd === null
      ? null
      : { amount: card.financial.planned_cost_usd, currency: document.board.currency.toUpperCase() });
    addCustomFieldValue(cardExternalId, 'cf_actual_cost', card.financial.actual_cost_usd === null
      ? null
      : { amount: card.financial.actual_cost_usd, currency: document.board.currency.toUpperCase() });
    addCustomFieldValue(cardExternalId, 'cf_actual_start', card.actual_start_date);
    addCustomFieldValue(cardExternalId, 'cf_actual_finish', card.actual_finish_date);
  }

  function normalizeAcceptanceStatus(status, accepted) {
    if (accepted === true || status === 'accepted') return 'accepted';
    if (['rejected', 'changes_requested', 'not_applicable'].includes(status)) return status;
    return 'pending_review';
  }

  function collectCardPlanning(card, cardExternalId, isControlCard) {
    const sourceDeliverable = isControlCard ? null : card.deliverable;
    cardPlanning.push({
      cardExternalId,
      cardType: ['activity', 'milestone', 'governance_reference', 'sprint_control'].includes(card.type)
        ? card.type
        : 'activity',
      sprintExternalIds: isControlCard ? [card.sprint_id] : card.sprint_ids,
      deliverable: isControlCard ? {
        title: card.deliverable || null,
        required: true,
        classification: 'sprint_report',
        countsAsDeliverable: true,
        evidenceRequired: [],
        acceptanceStatus: normalizeAcceptanceStatus(card.acceptance_status, null),
        reviewerParticipantExternalId: card.reviewer_member_ids[0] || null,
        reviewedAt: null,
        reviewComments: null
      } : {
        title: sourceDeliverable.name,
        required: sourceDeliverable.required,
        classification: sourceDeliverable.classification,
        countsAsDeliverable: sourceDeliverable.counts_as_deliverable,
        evidenceRequired: card.evidence_required,
        acceptanceStatus: normalizeAcceptanceStatus(
          sourceDeliverable.acceptance_status,
          sourceDeliverable.accepted
        ),
        reviewerParticipantExternalId: sourceDeliverable.reviewed_by,
        reviewedAt: toSourceDateTime(sourceDeliverable.reviewed_at),
        reviewComments: sourceDeliverable.review_comments
      }
    });
  }

  function createChecklists(card) {
    const sourceChecklists = [];
    if (card.checklist) {
      sourceChecklists.push({ name: 'Lista de control', items: card.checklist });
    }
    (card.checklist_template_ids || []).forEach((templateId) => {
      const template = document.checklist_templates.find((candidate) => candidate.id === templateId);
      if (template) {
        sourceChecklists.push({
          name: template.name,
          items: template.items.map((name) => ({ item: name, done: false }))
        });
      }
    });
    return sourceChecklists.map((checklist, checklistIndex) => {
      checklistSequence += 1;
      return {
        externalId: `checklist_${checklistSequence}`,
        name: truncate(checklist.name, 255),
        position: checklistIndex,
        items: checklist.items.map((item, itemIndex) => {
          checklistItemSequence += 1;
          return {
            externalId: `checklist_item_${checklistItemSequence}`,
            name: truncate(item.item, 255),
            position: itemIndex,
            completed: Boolean(item.done),
            dueAt: null,
            assigneeReferenceId: null
          };
        })
      };
    });
  }

  function createAttachments(card) {
    const sourceAttachments = [
      ...(card.attachments || []),
      ...(card.links || []).map((link) => ({ name: link.name, url: link.url }))
    ];
    return sourceAttachments.map((attachment) => {
      attachmentSequence += 1;
      if (attachment.url) {
        return {
          externalId: `attachment_${attachmentSequence}`,
          kind: 'externalLink',
          name: truncate(attachment.name, 255),
          portable: true,
          isCover: false,
          url: attachment.url
        };
      }
      nonPortableFiles += 1;
      return {
        externalId: `attachment_${attachmentSequence}`,
        kind: 'file',
        name: truncate(attachment.name, 255),
        portable: false,
        isCover: false,
        mimeType: attachment.mime_type || null,
        sizeBytes: attachment.size_bytes || null,
        url: null
      };
    });
  }

  function createComments(card) {
    return (card.comments || []).map((comment) => {
      commentSequence += 1;
      const createdAt = toSourceDateTime(comment.created_at || document.revision.date);
      return {
        externalId: `comment_${commentSequence}`,
        content: comment.content,
        authorReferenceId: comment.author_member_id
          ? memberReferenceIds.get(comment.author_member_id) || null
          : null,
        mentionedMemberReferenceIds: [],
        createdAt,
        updatedAt: createdAt
      };
    });
  }

  function createPortableCard(card, position) {
    cardSequence += 1;
    const externalId = `card_${cardSequence}`;
    portableIdBySourceCardId.set(card.id, externalId);
    const isControlCard = Object.hasOwn(card, 'column_id');
    const owner = membersById.get(card.owner_member_id);
    const allMemberIds = [
      card.owner_member_id,
      ...card.support_member_ids,
      ...card.reviewer_member_ids
    ];
    const memberReferences = [...new Set(allMemberIds.map((id) => memberReferenceIds.get(id)).filter(Boolean))];
    const sourceLabels = isControlCard ? [] : card.labels;
    const labelIds = [...new Set([
      ...sourceLabels.map((labelId) => labelReferenceIds.get(labelId)).filter(Boolean),
      statusLabelIds.get(card.status)
    ].filter(Boolean))];
    const startDate = isControlCard ? card.start_date : card.start_date_planned;
    const dueDate = isControlCard ? card.end_date : card.due_date_planned;
    const completedDate = card.status === 'completed'
      ? (isControlCard ? card.report_date : card.status_snapshot_date)
      : null;
    const assignmentGroups = [
      ['owner', [card.owner_member_id]],
      ['support', card.support_member_ids],
      ['reviewer', card.reviewer_member_ids]
    ];
    assignmentGroups.forEach(([responsibility, participantIds]) => {
      participantIds.forEach((participantExternalId) => cardAssignments.push({
        cardExternalId: externalId,
        participantExternalId,
        responsibility
      }));
    });
    collectCustomFieldValues(card, externalId, isControlCard);
    collectCardPlanning(card, externalId, isControlCard);
    return {
      externalId,
      name: truncate(card.title, 255),
      description: truncate(isControlCard ? card.deliverable : card.description, 20000),
      position,
      subjectId: null,
      priorityId: null,
      labelIds,
      memberReferenceIds: memberReferences,
      legacyAssignee: truncate(owner?.display_name || '', 100),
      startAt: toSourceDateTime(startDate),
      dueAt: toSourceDateTime(dueDate, true),
      timezone: document.board.timezone,
      reminderMinutesBefore: null,
      completedAt: toSourceDateTime(completedDate),
      archivedAt: null,
      coverColor: null,
      location: null,
      checklists: createChecklists(card),
      attachments: createAttachments(card),
      comments: createComments(card)
    };
  }

  const portableLists = orderedColumns.map((column, listIndex) => {
    const columnCards = [
      ...document.control_cards.filter((card) => card.column_id === column.id),
      ...document.cards.filter((card) => card.phase_id === column.id)
    ].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id, 'en'));
    return {
      externalId: columnReferenceIds.get(column.id),
      name: truncate(column.name, 100),
      color: ['#579bfc', '#00c875', '#fdab3d', '#a25ddc', '#e2445c'][listIndex % 5],
      completed: false,
      position: listIndex,
      cards: columnCards.map((card, cardIndex) => createPortableCard(card, cardIndex))
    };
  });

  const nativeDocument = {
    format: 'dexflow-board',
    formatVersion: '1.0',
    exportedAt: toSourceDateTime(document.revision.date),
    timezone: document.board.timezone,
    application: { name: 'DexFlow external import', version: document.schema.version },
    board: {
      externalId: 'board_1',
      name: truncate(document.board.name, 100),
      description: truncate(
        [document.board.project_name, document.board.organization].filter(Boolean).join('\n'),
        2000
      ),
      sourceCreatedAt: toSourceDateTime(document.board.project_start),
      settings: {
        sourceVisibility: 'private',
        backgroundType: 'default',
        backgroundValue: null,
        backgroundOpacity: 85,
        colorRulesEnabled: false,
        lastView: 'kanban',
        colorRules: []
      },
      members: membersWithEmail.map((member) => ({
        externalId: memberReferenceIds.get(member.id),
        displayName: truncate(member.display_name, 100),
        email: member.email
      })),
      subjects: [],
      priorities: [],
      labels: portableLabels,
      lists: portableLists
    }
  };

  const projectReferences = {
    participants: document.members.map((member) => ({
      externalId: member.id,
      nativeMemberReferenceId: memberReferenceIds.get(member.id) || null,
      displayName: member.display_name,
      email: member.email,
      projectRole: member.role
    })),
    cardAssignments,
    customFields: document.custom_fields.map((field, position) => ({
      externalId: field.id,
      name: field.name,
      fieldType: field.type,
      required: Boolean(field.required),
      defaultValue: field.default ?? null,
      minValue: field.min ?? null,
      maxValue: field.max ?? null,
      position,
      options: (field.options || (field.id === 'cf_sprint'
        ? document.sprints.map((sprint) => sprint.id)
        : [])).map((value) => ({
        value,
        label: document.sprints.find((sprint) => sprint.id === value)?.name || value
      }))
    })),
    cardCustomFieldValues,
    sprints: document.sprints.map((sprint, position) => ({
      externalId: sprint.id,
      name: sprint.name,
      startDate: sprint.start,
      endDate: sprint.end,
      reportDate: sprint.report_date,
      sprintType: sprint.type,
      reportName: sprint.deliverable,
      status: ({ pending: 'planned', active: 'active', in_review: 'in_review', completed: 'completed', cancelled: 'cancelled' })[sprint.status] || 'planned',
      position
    })),
    cardPlanning,
    cardDependencies: document.cards.flatMap((card) => card.dependencies.map((dependency) => ({
      predecessorCardExternalId: portableIdBySourceCardId.get(
        externalIdByWorkBreakdownCode.get(dependency.card_wbs)
      ),
      successorCardExternalId: portableIdBySourceCardId.get(card.id),
      dependencyType: dependency.relationship
    }))),
    resources: document.resource_catalog.map((resource) => ({
      externalId: resource.id,
      name: resource.name,
      resourceType: normalizeResourceType(resource.type),
      costModel: resource.cost_model,
      isCritical: Boolean(resource.critical_dependency)
    })),
    cardResources: document.cards.flatMap((card) => card.resources.map((resourceExternalId) => ({
      cardExternalId: portableIdBySourceCardId.get(card.id),
      resourceExternalId
    }))),
    cardFinancials: document.cards.map((card) => ({
      cardExternalId: portableIdBySourceCardId.get(card.id),
      currency: document.board.currency.toUpperCase(),
      plannedCost: card.financial.planned_cost_usd,
      actualCost: card.financial.actual_cost_usd,
      paymentStatus: normalizePaymentStatus(card.financial.payment_status)
    })),
    sprintFinancials: document.financial_tracking.enabled ? [{
      sprintExternalId: document.sprints[0]?.id,
      currency: document.financial_tracking.currency.toUpperCase(),
      plannedCost: document.financial_tracking.sprint_1_direct_disbursement_snapshot.planned_or_incurred_external_direct_cost_usd,
      actualCost: document.financial_tracking.sprint_1_direct_disbursement_snapshot.actual_external_direct_cost_usd,
      amountPaid: document.financial_tracking.sprint_1_direct_disbursement_snapshot.amount_paid_usd,
      pendingPayments: document.financial_tracking.sprint_1_direct_disbursement_snapshot.pending_payments_usd,
      note: document.financial_tracking.sprint_1_direct_disbursement_snapshot.note
    }].filter((entry) => entry.sprintExternalId) : [],
    views: document.views_recommended.map((view, position) => ({
      name: view.name,
      viewKind: normalizeProjectView(view).kind,
      filterValue: normalizeProjectView(view).value,
      configuration: view,
      position
    })),
    policies: [
      { policyType: 'acceptance', configuration: document.acceptance_policy },
      { policyType: 'evidence', configuration: document.evidence_policy }
    ],
    automations: document.automation_rules_recommended.map((automation) => ({
      name: automation.name,
      triggerText: automation.trigger,
      conditionText: automation.condition,
      actionText: automation.action
    })),
    settings: {
      projectName: document.board.project_name,
      organization: document.board.organization || null,
      course: document.board.course || null,
      groupName: document.board.group || null,
      methodology: document.board.methodology || null,
      projectStart: document.board.project_start,
      projectEnd: document.board.project_end,
      currency: document.board.currency.toUpperCase(),
      timezone: document.board.timezone,
      workDays: document.board.working_calendar.work_days,
      hoursPerWorkday: document.board.working_calendar.hours_per_workday,
      weekendsNonWorking: document.board.working_calendar.weekends_non_working,
      statusSnapshotDate: document.board.status_snapshot.date,
      statusSnapshotPurpose: document.board.status_snapshot.purpose,
      projectManagerParticipantExternalId: document.board.project_manager_member_id,
      reviewerParticipantExternalId: document.board.teacher_reviewer_member_id,
      sourceFormat: document.schema.name,
      sourceVersion: document.schema.version
    }
  };
  const counts = { nonPortableFiles };
  return {
    document: nativeDocument,
    projectReferences,
    warnings: buildExternalImportWarnings(document),
    conversionCounts: counts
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
      options: ['Usar fases como listas', 'Usar estados como listas'],
      selectedOption: 'Usar fases como listas'
    },
    {
      id: 'unmatched_members',
      title: 'Participantes sin cuenta',
      description: 'Los participantes sin correo o sin una cuenta del espacio necesitan conservarse como referencia u omitirse.',
      options: ['Conservar como referencia externa', 'Omitir asignaciones'],
      selectedOption: 'Conservar como referencia externa'
    },
    {
      id: 'project_roles',
      title: 'Roles del proyecto',
      description: 'Los roles y permisos del archivo se conservarán como información del proyecto y nunca otorgarán acceso al tablero.',
      options: ['Conservar como roles informativos'],
      selectedOption: 'Conservar como roles informativos'
    },
    {
      id: 'checklist_templates',
      title: 'Plantillas de checklist',
      description: 'Debe decidirse si las plantillas se convierten en checklists de cada tarjeta o permanecen como referencias.',
      options: ['Crear checklists', 'Conservar referencias'],
      selectedOption: 'Crear checklists'
    }
  ];
}

module.exports = {
  normalizeColor,
  normalizeResourceType,
  normalizePaymentStatus,
  normalizeProjectView,
  normalizeExternalProject,
  buildNativeImportDocument,
  buildExternalImportWarnings,
  parseExternalProjectDocument,
  validateExternalProjectReferences,
  getExternalMappingDecisions
};
