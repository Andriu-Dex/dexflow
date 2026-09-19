const { ValidationError } = require('../errors/AppError');
const { BOARD_IMPORT_LIMITS } = require('../constants/board-portability');
const { boardExportV1Schema } = require('../validators/board-portability.schemas');

const LIST_COLORS = ['#579bfc', '#00c875', '#fdab3d', '#a25ddc', '#e2445c'];

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function findArray(document, names) {
  for (const name of names) {
    if (Array.isArray(document[name])) return document[name];
  }
  return [];
}

function readText(value, fieldName, maximum = 255, required = false) {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(`Falta el campo ${fieldName}.`);
    return '';
  }
  if (typeof value !== 'string') throw new ValidationError(`El campo ${fieldName} debe ser texto.`);
  const text = value.trim();
  if (required && !text) throw new ValidationError(`El campo ${fieldName} no puede estar vacío.`);
  if (text.length > maximum) throw new ValidationError(`El campo ${fieldName} supera la longitud permitida.`);
  return text;
}

function normalizeDate(value, fieldName, endOfDay = false) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ValidationError(`La fecha ${fieldName} debe ser texto.`);
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}${endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z'}`
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) throw new ValidationError(`La fecha ${fieldName} no es válida.`);
  return date.toISOString();
}

function normalizedId(prefix, index) {
  return `${prefix}_${index + 1}`;
}

function sourceKey(value, fieldName, required = true) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`Falta el identificador ${fieldName}.`);
    return null;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new ValidationError(`El identificador ${fieldName} no es válido.`);
  }
  return String(value);
}

function uniqueSourceIds(rows, property, label) {
  const seen = new Set();
  rows.forEach((row, index) => {
    if (!isObject(row)) throw new ValidationError(`${label} contiene una entrada inválida.`);
    const key = sourceKey(row[property], `${label}[${index}].${property}`);
    if (seen.has(key)) throw new ValidationError(`${label} contiene identificadores duplicados.`);
    seen.add(key);
  });
}

function toSourceValues(value) {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return value.split(/[\s,;]+/).filter(Boolean);
  return [value];
}

function normalizeLabels(document, cards) {
  const names = [];
  findArray(document, ['labels', 'tags']).forEach((label) => {
    names.push(typeof label === 'string' ? label : label?.name);
  });
  cards.forEach((card) => {
    toSourceValues(card.labels || card.label_ids || card.tags).forEach((label) => names.push(label));
    if (typeof card.status === 'string') names.push(card.status);
  });
  const labels = [];
  const references = new Map();
  names.forEach((value) => {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || references.has(name.toLowerCase())) return;
    if (name.length > 100) throw new ValidationError('Una etiqueta supera la longitud permitida.');
    const externalId = normalizedId('label', labels.length);
    references.set(name.toLowerCase(), externalId);
    labels.push({ externalId, name, color: '#808080' });
  });
  return { labels, references };
}

function createChecklists(card, cardId) {
  const sourceChecklists = findArray(card, ['checklists', 'checklist']);
  return sourceChecklists.map((sourceChecklist, checklistIndex) => {
    const checklist = Array.isArray(sourceChecklist)
      ? { name: 'Checklist', items: sourceChecklist }
      : sourceChecklist;
    if (!isObject(checklist)) throw new ValidationError('Un checklist no es válido.');
    const items = findArray(checklist, ['items', 'tasks', 'entries']);
    return {
      externalId: `checklist_${cardId}_${checklistIndex + 1}`,
      name: readText(checklist.name || checklist.title || 'Checklist', 'checklist.name', 255, true),
      position: checklistIndex,
      items: items.map((item, itemIndex) => ({
        externalId: `checklist_item_${cardId}_${checklistIndex + 1}_${itemIndex + 1}`,
        name: readText(typeof item === 'string' ? item : item?.name || item?.title, 'checklist.item', 255, true),
        position: itemIndex,
        completed: Boolean(typeof item === 'object' && (item.completed || item.done)),
        dueAt: null,
        assigneeReferenceId: null
      }))
    };
  });
}

function normalizeDeliverable(value) {
  if (!isObject(value)) return null;
  const title = readText(value.name || value.title, 'deliverable.name', 20000);
  if (!title) return null;
  const acceptanceStatuses = new Set(['not_applicable', 'pending_review', 'accepted', 'rejected', 'changes_requested']);
  const status = typeof value.acceptance_status === 'string' && acceptanceStatuses.has(value.acceptance_status)
    ? value.acceptance_status
    : 'pending_review';
  return {
    title,
    required: Boolean(value.required),
    classification: readText(value.classification || 'activity_deliverable', 'deliverable.classification', 100, true),
    countsAsDeliverable: Boolean(value.counts_as_deliverable),
    evidenceRequired: toSourceValues(value.evidence_required).filter((item) => typeof item === 'string').slice(0, 100),
    acceptanceStatus: status,
    reviewerParticipantExternalId: null,
    reviewedAt: null,
    reviewComments: null
  };
}

function ensureAcyclicDependencies(dependencies, cardsById) {
  const successors = new Map([...cardsById.keys()].map((id) => [id, []]));
  dependencies.forEach((dependency) => {
    if (dependency.predecessorCardExternalId === dependency.successorCardExternalId) {
      throw new ValidationError('Una tarjeta no puede depender de sí misma.');
    }
    successors.get(dependency.predecessorCardExternalId).push(dependency.successorCardExternalId);
  });
  const visiting = new Set();
  const visited = new Set();
  const visit = (cardId) => {
    if (visiting.has(cardId)) throw new ValidationError('Las dependencias entre tarjetas contienen un ciclo.');
    if (visited.has(cardId)) return;
    visiting.add(cardId);
    successors.get(cardId).forEach(visit);
    visiting.delete(cardId);
    visited.add(cardId);
  };
  [...cardsById.keys()].forEach(visit);
}

function isFlexibleProjectDocument(document) {
  if (!isObject(document)) return false;
  const project = isObject(document.project) ? document.project : document.board;
  const lists = findArray(document, ['columns', 'lists', 'phases']);
  const cards = [...findArray(document, ['cards', 'tasks']), ...findArray(document, ['control_cards'])];
  return isObject(project) && typeof (project.name || project.title) === 'string'
    && lists.length > 0 && cards.length > 0;
}

function countPortableReferences(document) {
  const cards = document.board.lists.flatMap((list) => list.cards);
  return {
    cardCount: cards.length,
    checklistCount: cards.reduce((total, card) => total + card.checklists.length, 0),
    checklistItemCount: cards.reduce((total, card) => total + card.checklists.reduce(
      (checklistTotal, checklist) => checklistTotal + checklist.items.length, 0
    ), 0),
    attachmentCount: 0,
    commentCount: 0
  };
}

function parseFlexibleProjectDocument(document) {
  if (!isFlexibleProjectDocument(document)) {
    throw new ValidationError('El JSON flexible debe incluir proyecto, al menos una lista o fase y una tarjeta o tarea.');
  }
  const project = isObject(document.project) ? document.project : document.board;
  const sourceLists = findArray(document, ['columns', 'lists', 'phases']);
  const sourceCards = [...findArray(document, ['control_cards']), ...findArray(document, ['cards', 'tasks'])];
  if (sourceLists.length > BOARD_IMPORT_LIMITS.lists || sourceCards.length > BOARD_IMPORT_LIMITS.cards) {
    throw new ValidationError('El JSON flexible supera el número permitido de listas o tarjetas.');
  }
  uniqueSourceIds(sourceLists, 'id', 'Las listas');
  uniqueSourceIds(sourceCards, 'id', 'Las tarjetas');

  const listReferences = new Map(sourceLists.map((list, index) => [
    sourceKey(list.id, `listas[${index}].id`), normalizedId('list', index)
  ]));
  const cardReferences = new Map(sourceCards.map((card, index) => [
    sourceKey(card.id, `tarjetas[${index}].id`), normalizedId('card', index)
  ]));
  const wbsReferences = new Map();
  sourceCards.forEach((card, index) => {
    if (card.wbs === undefined || card.wbs === null || card.wbs === '') return;
    const wbs = sourceKey(card.wbs, `tarjetas[${index}].wbs`);
    if (wbsReferences.has(wbs)) throw new ValidationError('Las tarjetas contienen códigos WBS duplicados.');
    wbsReferences.set(wbs, cardReferences.get(sourceKey(card.id, `tarjetas[${index}].id`)));
  });

  const sourceMembers = findArray(document, ['members', 'participants']);
  uniqueSourceIds(sourceMembers, 'id', 'Los participantes');
  const memberReferences = new Map();
  const participantReferences = new Map();
  const members = [];
  const participants = sourceMembers.map((member, index) => {
    const sourceId = sourceKey(member.id, `participantes[${index}].id`);
    const email = typeof member.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email.trim())
      ? member.email.trim().toLowerCase()
      : null;
    const participantId = normalizedId('participant', index);
    participantReferences.set(sourceId, participantId);
    if (email) {
      const memberId = normalizedId('member', members.length);
      memberReferences.set(sourceId, memberId);
      members.push({ externalId: memberId, displayName: readText(member.name || member.display_name, 'participant.name', 100, true), email });
    }
    return {
      externalId: participantId,
      nativeMemberReferenceId: memberReferences.get(sourceId) || null,
      displayName: readText(member.name || member.display_name, 'participant.name', 100, true),
      email,
      projectRole: readText(member.role || 'Participante externo', 'participant.role', 100, true)
    };
  });

  const sourceSprints = findArray(document, ['sprints']);
  uniqueSourceIds(sourceSprints, 'id', 'Los sprints');
  const sprintReferences = new Map();
  const sprints = sourceSprints.map((sprint, index) => {
    const sourceId = sourceKey(sprint.id, `sprints[${index}].id`);
    const start = normalizeDate(sprint.start || sprint.start_date, `sprints[${index}].start`);
    const end = normalizeDate(sprint.end || sprint.end_date, `sprints[${index}].end`);
    if (!start || !end || start > end) throw new ValidationError('Un sprint tiene fechas inválidas.');
    const externalId = normalizedId('sprint', index);
    sprintReferences.set(sourceId, externalId);
    return {
      externalId,
      name: readText(sprint.name || `Sprint ${index + 1}`, 'sprint.name', 255, true),
      startDate: start.slice(0, 10), endDate: end.slice(0, 10), reportDate: end.slice(0, 10),
      sprintType: 'imported', reportName: '', status: 'planned', position: index
    };
  });

  const { labels, references: labelReferences } = normalizeLabels(document, sourceCards);
  const dependencies = [];
  const cardPlanning = [];
  const cardAssignments = [];
  const cardsById = new Map();
  const lists = sourceLists.map((list, listIndex) => ({
    externalId: listReferences.get(sourceKey(list.id, `listas[${listIndex}].id`)),
    name: readText(list.name || list.title, 'lista.name', 100, true),
    color: LIST_COLORS[listIndex % LIST_COLORS.length], completed: false, position: listIndex, cards: []
  }));
  const listById = new Map(lists.map((list) => [list.externalId, list]));

  sourceCards.forEach((card, cardIndex) => {
    const sourceId = sourceKey(card.id, `tarjetas[${cardIndex}].id`);
    const cardId = cardReferences.get(sourceId);
    const sourceListId = sourceKey(card.column_id ?? card.phase_id ?? card.list_id, `tarjetas[${cardIndex}].lista`, false);
    const listId = sourceListId ? listReferences.get(sourceListId) : lists[0].externalId;
    if (!listId) throw new ValidationError(`La tarjeta “${readText(card.title || card.name, 'tarjeta.title', 255, true)}” hace referencia a una lista inexistente.`);
    const startAt = normalizeDate(card.start_date_planned || card.start_date || card.startAt, `tarjetas[${cardIndex}].inicio`);
    const dueAt = normalizeDate(card.due_date_planned || card.due_date || card.end_date || card.dueAt, `tarjetas[${cardIndex}].fin`, true);
    if (startAt && dueAt && startAt > dueAt) throw new ValidationError('Una tarjeta tiene una fecha final anterior a la inicial.');
    const sourceLabels = [
      ...toSourceValues(card.labels || card.label_ids || card.tags),
      ...(typeof card.status === 'string' ? [card.status] : [])
    ];
    const labelIds = sourceLabels.map((label) => labelReferences.get(String(label).trim().toLowerCase())).filter(Boolean);
    const memberSourceIds = [card.owner_member_id, ...toSourceValues(card.support_member_ids)].filter((value) => value !== undefined && value !== null);
    const memberReferenceIds = memberSourceIds.map((value) => memberReferences.get(String(value))).filter(Boolean);
    const portableCard = {
      externalId: cardId,
      name: readText(card.title || card.name, 'tarjeta.title', 255, true),
      description: readText(card.description || card.notes || '', 'tarjeta.description', 20000),
      position: listById.get(listId).cards.length,
      subjectId: null, priorityId: null, labelIds, memberReferenceIds, legacyAssignee: '',
      startAt, dueAt, timezone: null, reminderMinutesBefore: null,
      completedAt: normalizeDate(card.completed_at || card.completedAt, `tarjetas[${cardIndex}].completada`),
      archivedAt: null, coverColor: null, location: null,
      checklists: createChecklists(card, cardIndex + 1), attachments: [], comments: []
    };
    listById.get(listId).cards.push(portableCard);
    cardsById.set(cardId, portableCard);
    const type = ['milestone', 'hito'].includes(String(card.type || '').toLowerCase())
      ? 'milestone'
      : ['reference', 'control', 'governance_reference'].includes(String(card.type || '').toLowerCase())
        ? 'governance_reference' : 'activity';
    const sprintSourceId = sourceKey(card.sprint_id, `tarjetas[${cardIndex}].sprint`, false);
    cardPlanning.push({
      cardExternalId: cardId,
      cardType: type,
      sprintExternalIds: sprintSourceId && sprintReferences.has(sprintSourceId) ? [sprintReferences.get(sprintSourceId)] : [],
      deliverable: normalizeDeliverable(card.deliverable)
    });
    memberSourceIds.forEach((memberId, assignmentIndex) => {
      const participantId = participantReferences.get(String(memberId));
      if (participantId) cardAssignments.push({ cardExternalId: cardId, participantExternalId: participantId, responsibility: assignmentIndex === 0 ? 'owner' : 'support' });
    });
    const predecessors = card.dependencies || card.predecessors_wbs || card.predecessor_ids || [];
    toSourceValues(predecessors).forEach((predecessor) => {
      const reference = isObject(predecessor) ? predecessor.card_id || predecessor.card_wbs || predecessor.id : predecessor;
      const predecessorId = cardReferences.get(String(reference)) || wbsReferences.get(String(reference));
      if (!predecessorId) throw new ValidationError(`La tarjeta “${portableCard.name}” tiene una dependencia inexistente.`);
      dependencies.push({ predecessorCardExternalId: predecessorId, successorCardExternalId: cardId, dependencyType: 'finish_to_start' });
    });
  });
  ensureAcyclicDependencies(dependencies, cardsById);

  const schema = isObject(document.schema) ? document.schema : {};
  const sourceVersion = typeof schema.version === 'string' ? schema.version.slice(0, 20) : 'unspecified';
  const sourceFormat = typeof schema.name === 'string' ? schema.name.slice(0, 100) : 'ai-project-json';
  const projectStart = normalizeDate(project.start_date || project.project_start, 'proyecto.inicio');
  const projectEnd = normalizeDate(project.end_date || project.project_end, 'proyecto.fin');
  if (projectStart && projectEnd && projectStart > projectEnd) throw new ValidationError('El proyecto tiene una fecha final anterior a la inicial.');
  const projectName = readText(project.name || project.title, 'proyecto.name', 255, true);
  const warnings = [
    'Se importaron únicamente los campos reconocidos del JSON generado por IA.',
    'Los permisos, automatizaciones, adjuntos locales y campos desconocidos se omitieron.'
  ];
  if (projectName.length > 100) {
    warnings.push('El nombre del proyecto se acortó para respetar el límite de los tableros de DexFlow.');
  }
  const nativeDocument = {
    format: 'dexflow-board', formatVersion: '1.0', exportedAt: projectStart || new Date().toISOString(), timezone: 'UTC',
    application: { name: 'DexFlow flexible import', version: sourceVersion },
    board: {
      externalId: 'board_1', name: projectName.slice(0, 100),
      description: readText(project.description || project.governance_note || '', 'proyecto.description', 2000),
      sourceCreatedAt: projectStart || new Date().toISOString(),
      settings: { sourceVisibility: 'private', backgroundType: 'default', backgroundValue: null, backgroundOpacity: 85, colorRulesEnabled: false, lastView: 'kanban', colorRules: [] },
      members, subjects: [], priorities: [], labels, lists
    }
  };
  if (sourceMembers.some((member) => !memberReferences.has(sourceKey(member.id, 'participante.id')))) {
    warnings.push('Los participantes sin correo válido se conservaron solo como referencias del proyecto.');
  }
  const parsed = boardExportV1Schema.parse(nativeDocument);
  return {
    document: parsed,
    counts: countPortableReferences(parsed),
    warnings,
    normalized: { format: sourceFormat, formatVersion: sourceVersion, projectName: parsed.board.name },
    projectReferences: {
      participants, cardAssignments, customFields: [], cardCustomFieldValues: [], sprints, cardPlanning,
      cardDependencies: dependencies, resources: [], cardResources: [], cardFinancials: [], sprintFinancials: [],
      views: [], policies: [], automations: [],
      settings: {
        projectName, organization: null, course: null, groupName: null, methodology: null,
        projectStart: projectStart?.slice(0, 10) || null, projectEnd: projectEnd?.slice(0, 10) || null,
        currency: 'USD', timezone: 'UTC', workDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        hoursPerWorkday: 8, weekendsNonWorking: true, statusSnapshotDate: null, statusSnapshotPurpose: null,
        projectManagerParticipantExternalId: null, reviewerParticipantExternalId: null,
        sourceFormat, sourceVersion
      }
    }
  };
}

module.exports = { isFlexibleProjectDocument, parseFlexibleProjectDocument };
