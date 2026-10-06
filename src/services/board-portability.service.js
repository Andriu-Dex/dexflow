const crypto = require('crypto');
const packageDefinition = require('../../package.json');
const config = require('../config/env');
const portabilityRepository = require('../repositories/board-portability.repository');
const boardAccessService = require('./board-access.service');
const externalBoardImportService = require('./external-board-import.service');
const flexibleProjectImportService = require('./flexible-project-import.service');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../errors/AppError');
const {
  BOARD_EXPORT_FORMAT,
  BOARD_EXPORT_VERSION,
  EXTERNAL_PROJECT_FORMAT,
  EXTERNAL_PROJECT_VERSION,
  BOARD_IMPORT_LIMITS,
  BOARD_IMPORT_TOKEN_LIFETIME_MS,
  MAX_BOARD_IMPORT_BYTES
} = require('../constants/board-portability');
const {
  boardExportV1Schema,
  isSafePortableGradient
} = require('../validators/board-portability.schemas');
const { externalProjectHeaderSchema } = require('../validators/external-board-import.schemas');

const importFormats = [
  {
    kind: 'native',
    name: BOARD_EXPORT_FORMAT,
    supportedVersion: BOARD_EXPORT_VERSION,
    detect(document) {
      return document?.format === BOARD_EXPORT_FORMAT && typeof document.formatVersion === 'string'
        ? document.formatVersion
        : null;
    },
    parse(document) {
      const parsedDocument = boardExportV1Schema.parse(document);
      return {
        document: parsedDocument,
        counts: validatePortableReferences(parsedDocument),
        normalized: null
      };
    }
  },
  {
    kind: 'external_project',
    name: EXTERNAL_PROJECT_FORMAT,
    supportedVersion: EXTERNAL_PROJECT_VERSION,
    detect(document) {
      const header = externalProjectHeaderSchema.safeParse(document);
      return header.success && header.data.schema.name === EXTERNAL_PROJECT_FORMAT
        && header.data.schema.version === EXTERNAL_PROJECT_VERSION
        ? header.data.schema.version
        : null;
    },
    parse(document) {
      return externalBoardImportService.parseExternalProjectDocument(document);
    }
  },
  {
    kind: 'flexible_project',
    name: 'ai-project-json',
    supportedVersion: null,
    detect(document) {
      if (!flexibleProjectImportService.isFlexibleProjectDocument(document)) return null;
      return typeof document.schema?.version === 'string' ? document.schema.version : 'sin versión';
    },
    parse(document) {
      return flexibleProjectImportService.parseFlexibleProjectDocument(document);
    }
  }
];

function validateJsonComplexity(document) {
  const stack = [{ value: document, depth: 0 }];
  let visitedNodes = 0;
  while (stack.length > 0) {
    const { value, depth } = stack.pop();
    visitedNodes += 1;
    if (depth > 50) throw new ValidationError('El archivo JSON supera la profundidad permitida.');
    if (visitedNodes > 200000) throw new ValidationError('El archivo JSON contiene demasiados elementos.');
    if (!value || typeof value !== 'object') continue;
    const children = Array.isArray(value) ? value : Object.values(value);
    children.forEach((child) => stack.push({ value: child, depth: depth + 1 }));
  }
}

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
}

function addToMapArray(map, key, value) {
  const items = map.get(key) || [];
  items.push(value);
  map.set(key, items);
}

function createExternalIdMap(rows, prefix, key = 'id') {
  return new Map(rows.map((row, index) => [row[key], `${prefix}_${index + 1}`]));
}

function buildExportDocument(data, exportedAt = new Date()) {
  const memberIdentities = new Map();
  data.members.forEach((member) => {
    memberIdentities.set(member.email.toLowerCase(), {
      databaseId: member.user_id,
      displayName: member.name,
      email: member.email.toLowerCase()
    });
  });
  data.comments.forEach((comment) => {
    const email = (comment.source_author_email || comment.author_email || '').toLowerCase();
    if (!email || memberIdentities.has(email)) return;
    memberIdentities.set(email, {
      databaseId: null,
      displayName: comment.source_author_name || comment.author_name || 'Autor original',
      email
    });
  });
  const portableMembers = [...memberIdentities.values()]
    .sort((left, right) => left.email.localeCompare(right.email, 'en'))
    .map((member, index) => ({ ...member, externalId: `member_${index + 1}` }));
  const memberIdByDatabaseId = new Map(
    portableMembers.filter((member) => member.databaseId)
      .map((member) => [member.databaseId, member.externalId])
  );
  const memberIdByEmail = new Map(
    portableMembers.map((member) => [member.email, member.externalId])
  );

  const columnIdMap = createExternalIdMap(data.columns, 'list');
  const subjectIdMap = createExternalIdMap(data.subjects, 'subject');
  const priorityIdMap = createExternalIdMap(data.priorities, 'priority');
  const labelIdMap = createExternalIdMap(data.labels, 'label');
  const taskIdMap = createExternalIdMap(data.tasks, 'card');
  const checklistIdMap = createExternalIdMap(data.checklists, 'checklist');
  const checklistItemIdMap = createExternalIdMap(data.checklistItems, 'checklist_item');
  const attachmentIdMap = createExternalIdMap(data.attachments, 'attachment');
  const commentIdMap = createExternalIdMap(data.comments, 'comment');

  const taskMembers = new Map();
  data.cardMembers.forEach((membership) => addToMapArray(
    taskMembers,
    membership.task_id,
    memberIdByDatabaseId.get(membership.user_id)
  ));
  const taskLabels = new Map();
  data.cardLabels.forEach((assignment) => addToMapArray(
    taskLabels,
    assignment.task_id,
    labelIdMap.get(assignment.label_id)
  ));
  const itemsByChecklist = new Map();
  data.checklistItems.forEach((item) => addToMapArray(itemsByChecklist, item.checklist_id, item));
  const checklistsByTask = new Map();
  data.checklists.forEach((checklist) => addToMapArray(checklistsByTask, checklist.task_id, checklist));
  const attachmentsByTask = new Map();
  data.attachments.forEach((attachment) => addToMapArray(attachmentsByTask, attachment.task_id, attachment));
  const commentMentions = new Map();
  data.commentMentions.forEach((mention) => addToMapArray(
    commentMentions,
    String(mention.comment_id),
    memberIdByDatabaseId.get(mention.mentioned_user_id)
  ));
  const commentsByTask = new Map();
  data.comments.forEach((comment) => addToMapArray(commentsByTask, comment.task_id, comment));
  const tasksByColumn = new Map();
  data.tasks.forEach((task) => addToMapArray(tasksByColumn, task.column_id, task));

  const settings = data.settings;
  const hasPortableColor = settings?.background_type === 'color'
    && /^#[0-9a-fA-F]{6}$/.test(settings.background_value || '');
  const hasPortableGradient = settings?.background_type === 'gradient'
    && isSafePortableGradient(settings.background_value);
  const portableBackgroundType = hasPortableColor
    ? 'color'
    : hasPortableGradient ? 'gradient' : 'default';

  const document = {
    format: BOARD_EXPORT_FORMAT,
    formatVersion: BOARD_EXPORT_VERSION,
    exportedAt: exportedAt.toISOString(),
    timezone: 'UTC',
    application: {
      name: 'DexFlow',
      version: packageDefinition.version
    },
    board: {
      externalId: 'board_1',
      name: data.board.name,
      description: data.board.description || '',
      sourceCreatedAt: toIso(data.board.created_at),
      settings: {
        subjectLabel: data.board.subject_label || 'Materia',
        sourceVisibility: data.board.visibility,
        backgroundType: portableBackgroundType,
        backgroundValue: portableBackgroundType === 'default' ? null : settings?.background_value || null,
        backgroundOpacity: settings?.background_opacity ?? 85,
        colorRulesEnabled: Boolean(settings?.color_rules_enabled),
        lastView: settings?.last_view || 'table',
        colorRules: data.colorRules.map((rule) => ({
          target: rule.target,
          columnName: rule.column_name,
          valueText: rule.value_text,
          color: rule.color
        }))
      },
      members: portableMembers.map(({ externalId, displayName, email }) => ({
        externalId,
        displayName,
        email
      })),
      subjects: data.subjects.map((subject) => ({
        externalId: subjectIdMap.get(subject.id),
        name: subject.name,
        color: subject.color
      })),
      priorities: data.priorities.map((priority) => ({
        externalId: priorityIdMap.get(priority.id),
        name: priority.name,
        color: priority.color,
        icon: priority.icon || '',
        level: priority.level || 0
      })),
      labels: data.labels.map((label) => ({
        externalId: labelIdMap.get(label.id),
        name: label.name,
        color: label.color
      })),
      lists: data.columns.map((column, listIndex) => ({
        externalId: columnIdMap.get(column.id),
        name: column.name,
        color: column.color,
        completed: Boolean(column.is_done),
        position: listIndex,
        cards: (tasksByColumn.get(column.id) || []).map((task, cardIndex) => ({
          externalId: taskIdMap.get(task.id),
          name: task.name,
          description: task.description || task.notes || '',
          position: cardIndex,
          subjectId: task.subject_id ? subjectIdMap.get(task.subject_id) || null : null,
          priorityId: task.priority_id ? priorityIdMap.get(task.priority_id) || null : null,
          labelIds: (taskLabels.get(task.id) || []).filter(Boolean),
          memberReferenceIds: (taskMembers.get(task.id) || []).filter(Boolean),
          legacyAssignee: task.assignee || '',
          startAt: toIso(task.start_at),
          dueAt: toIso(task.due_at),
          timezone: task.timezone || null,
          reminderMinutesBefore: task.reminder_minutes_before,
          completedAt: toIso(task.completed_at),
          archivedAt: toIso(task.deleted_at),
          coverColor: task.cover_color || null,
          location: task.address_text ? {
            addressText: task.address_text,
            name: task.location_name || null,
            latitude: task.latitude === null ? null : Number(task.latitude),
            longitude: task.longitude === null ? null : Number(task.longitude)
          } : null,
          checklists: (checklistsByTask.get(task.id) || []).map((checklist, checklistIndex) => ({
            externalId: checklistIdMap.get(checklist.id),
            name: checklist.title,
            position: checklistIndex,
            items: (itemsByChecklist.get(checklist.id) || []).map((item, itemIndex) => ({
              externalId: checklistItemIdMap.get(item.id),
              name: item.title,
              position: itemIndex,
              completed: Boolean(item.is_completed),
              dueAt: toIso(item.due_at),
              assigneeReferenceId: item.assignee_id
                ? memberIdByDatabaseId.get(item.assignee_id) || null
                : null
            }))
          })),
          attachments: (attachmentsByTask.get(task.id) || []).map((attachment) => (
            attachment.kind === 'external_link'
              ? {
                externalId: attachmentIdMap.get(attachment.id),
                kind: 'externalLink',
                name: attachment.display_name,
                portable: true,
                isCover: String(task.cover_attachment_id) === String(attachment.id),
                url: attachment.external_url
              }
              : {
                externalId: attachmentIdMap.get(attachment.id),
                kind: 'file',
                name: attachment.display_name,
                portable: false,
                isCover: String(task.cover_attachment_id) === String(attachment.id),
                mimeType: attachment.mime_type || null,
                sizeBytes: attachment.size_bytes === null ? null : Number(attachment.size_bytes),
                url: null
              }
          )),
          comments: (commentsByTask.get(task.id) || []).map((comment) => {
            const authorEmail = (comment.source_author_email || comment.author_email || '').toLowerCase();
            return {
              externalId: commentIdMap.get(String(comment.id)) || commentIdMap.get(comment.id),
              content: comment.content,
              authorReferenceId: authorEmail ? memberIdByEmail.get(authorEmail) || null : null,
              mentionedMemberReferenceIds: (commentMentions.get(String(comment.id)) || []).filter(Boolean),
              createdAt: toIso(comment.source_created_at || comment.created_at),
              updatedAt: toIso(comment.updated_at)
            };
          })
        }))
      }))
    }
  };
  return boardExportV1Schema.parse(document);
}

function ensureUnique(values, label) {
  const seen = new Set();
  for (const value of values) {
    const key = typeof value === 'string' ? value.toLocaleLowerCase('es') : value;
    if (seen.has(key)) throw new ValidationError(`${label} contiene valores duplicados.`);
    seen.add(key);
  }
}

function validatePortableReferences(document) {
  const { board } = document;
  const allExternalIds = [board.externalId];
  const members = new Set(board.members.map((member) => member.externalId));
  const subjects = new Set(board.subjects.map((subject) => subject.externalId));
  const priorities = new Set(board.priorities.map((priority) => priority.externalId));
  const labels = new Set(board.labels.map((label) => label.externalId));
  ensureUnique(
    board.members.map((member) => member.email).filter(Boolean),
    'La lista de miembros'
  );
  ensureUnique(board.subjects.map((subject) => subject.name), 'Las materias');
  ensureUnique(board.priorities.map((priority) => priority.name), 'Las prioridades');
  ensureUnique(board.labels.map((label) => label.name), 'Las etiquetas');
  ensureUnique(board.lists.map((list) => list.name), 'Las listas');
  ensureUnique(board.lists.map((list) => list.position), 'Las posiciones de listas');
  allExternalIds.push(
    ...members,
    ...subjects,
    ...priorities,
    ...labels,
    ...board.lists.map((list) => list.externalId)
  );

  let cardCount = 0;
  let checklistCount = 0;
  let checklistItemCount = 0;
  let attachmentCount = 0;
  let commentCount = 0;
  for (const list of board.lists) {
    ensureUnique(list.cards.map((card) => card.position), `Las posiciones de tarjetas en “${list.name}”`);
    for (const card of list.cards) {
      cardCount += 1;
      allExternalIds.push(card.externalId);
      if (card.subjectId && !subjects.has(card.subjectId)) {
        throw new ValidationError(`La tarjeta “${card.name}” hace referencia a una materia inexistente.`);
      }
      if (card.priorityId && !priorities.has(card.priorityId)) {
        throw new ValidationError(`La tarjeta “${card.name}” hace referencia a una prioridad inexistente.`);
      }
      ensureUnique(card.labelIds, `Las etiquetas de la tarjeta “${card.name}”`);
      ensureUnique(card.memberReferenceIds, `Los responsables de la tarjeta “${card.name}”`);
      card.labelIds.forEach((labelId) => {
        if (!labels.has(labelId)) {
          throw new ValidationError(`La tarjeta “${card.name}” hace referencia a una etiqueta inexistente.`);
        }
      });
      card.memberReferenceIds.forEach((memberId) => {
        if (!members.has(memberId)) {
          throw new ValidationError(`La tarjeta “${card.name}” hace referencia a un responsable inexistente.`);
        }
      });
      ensureUnique(card.checklists.map((checklist) => checklist.position), `Los checklists de “${card.name}”`);
      for (const checklist of card.checklists) {
        checklistCount += 1;
        allExternalIds.push(checklist.externalId);
        ensureUnique(checklist.items.map((item) => item.position), `Los elementos de “${checklist.name}”`);
        for (const item of checklist.items) {
          checklistItemCount += 1;
          allExternalIds.push(item.externalId);
          if (item.assigneeReferenceId && !members.has(item.assigneeReferenceId)) {
            throw new ValidationError(`El elemento “${item.name}” hace referencia a un responsable inexistente.`);
          }
        }
      }
      for (const attachment of card.attachments) {
        attachmentCount += 1;
        allExternalIds.push(attachment.externalId);
      }
      for (const comment of card.comments) {
        commentCount += 1;
        allExternalIds.push(comment.externalId);
        if (comment.authorReferenceId && !members.has(comment.authorReferenceId)) {
          throw new ValidationError('Un comentario hace referencia a un autor inexistente.');
        }
        ensureUnique(comment.mentionedMemberReferenceIds, 'Las menciones de un comentario');
        comment.mentionedMemberReferenceIds.forEach((memberId) => {
          if (!members.has(memberId)) {
            throw new ValidationError('Un comentario hace referencia a una mención inexistente.');
          }
        });
      }
    }
  }
  ensureUnique(allExternalIds, 'Los identificadores portables');
  if (cardCount > BOARD_IMPORT_LIMITS.cards) throw new ValidationError('El archivo contiene demasiadas tarjetas.');
  if (checklistCount > BOARD_IMPORT_LIMITS.checklists) throw new ValidationError('El archivo contiene demasiados checklists.');
  if (checklistItemCount > BOARD_IMPORT_LIMITS.checklistItems) throw new ValidationError('El archivo contiene demasiados elementos de checklist.');
  if (attachmentCount > BOARD_IMPORT_LIMITS.attachments) throw new ValidationError('El archivo contiene demasiados adjuntos.');
  if (commentCount > BOARD_IMPORT_LIMITS.comments) throw new ValidationError('El archivo contiene demasiados comentarios.');
  return { cardCount, checklistCount, checklistItemCount, attachmentCount, commentCount };
}

function getNativeCardForPath(document, path) {
  if (path[0] !== 'board' || path[1] !== 'lists' || path[3] !== 'cards') return null;
  return document?.board?.lists?.[path[2]]?.cards?.[path[4]] || null;
}

function getImportValidationMessage(issue, document) {
  const path = issue.path || [];
  if (path[0] === 'board' && path[1] === 'members' && Number.isInteger(path[2]) && path[3] === 'email') {
    const member = document?.board?.members?.[path[2]];
    const memberName = typeof member?.displayName === 'string' ? ` de “${member.displayName}”` : '';
    return {
      message: `El correo electrónico${memberName} no es válido. Usa un correo válido o deja el valor como null si solo es una persona de referencia.`,
      helpTopic: 'members'
    };
  }

  const card = getNativeCardForPath(document, path);
  if (card && ['startAt', 'dueAt', 'completedAt'].includes(path.at(-1))) {
    return {
      message: `Revisa las fechas de la tarjeta “${card.name}”. Deben usar fecha y hora completas con zona horaria, por ejemplo 2026-09-19T14:00:00.000Z.`,
      helpTopic: 'dates'
    };
  }
  if (card && path.at(-1) === 'name') {
    return {
      message: 'Una tarjeta necesita un nombre. Corrige el nombre vacío y vuelve a importar el archivo.',
      helpTopic: 'basics'
    };
  }
  if (path.includes('lists')) {
    return {
      message: 'Revisa una de las listas o tarjetas del archivo. Cada lista necesita un nombre y cada tarjeta debe tener los datos básicos completos.',
      helpTopic: 'basics'
    };
  }
  if (path[0] === 'board' && path[1] === 'settings' && path[2] === 'backgroundValue') {
    return {
      message: 'El fondo del tablero no es válido. Usa un color hexadecimal o un degradado de DexFlow, sin enlaces externos.',
      helpTopic: 'basics'
    };
  }
  if (path[0] === 'board') {
    return {
      message: 'Revisa la información principal del tablero. Corrige el dato señalado en la guía y vuelve a intentarlo.',
      helpTopic: 'basics'
    };
  }
  return {
    message: 'El archivo tiene un dato que DexFlow no puede usar. Revisa la guía y vuelve a intentarlo.',
    helpTopic: 'basics'
  };
}

function getImportHelpTopic(message) {
  const normalizedMessage = String(message || '').toLocaleLowerCase('es');
  if (/correo|miembro|participante|responsable/.test(normalizedMessage)) return 'members';
  if (/fecha|vencimiento|inicio|zona horaria/.test(normalizedMessage)) return 'dates';
  return 'basics';
}

function parseImportDocument(rawDocument) {
  if (Buffer.byteLength(rawDocument, 'utf8') > MAX_BOARD_IMPORT_BYTES) {
    throw new ValidationError('El archivo supera el límite de 10 MB.', 'basics');
  }
  let untrustedDocument;
  try {
    untrustedDocument = JSON.parse(rawDocument);
  } catch {
    throw new ValidationError('El archivo está dañado o no contiene JSON válido. Revisa las comas, llaves y comillas antes de intentarlo de nuevo.', 'basics');
  }
  validateJsonComplexity(untrustedDocument);
  const format = importFormats.find((candidate) => candidate.detect(untrustedDocument) !== null);
  if (!format) {
    throw new ValidationError(
      'El archivo no tiene un proyecto que DexFlow pueda reconocer. Incluye un nombre, al menos una lista o fase y una tarjeta o tarea.',
      'basics'
    );
  }
  const detectedVersion = format.detect(untrustedDocument);
  if (format.supportedVersion && detectedVersion !== format.supportedVersion) {
    throw new ValidationError(
      `Este archivo utiliza la versión ${detectedVersion} del formato ${format.name}. `
      + `La versión compatible es ${format.supportedVersion}.`,
      'basics'
    );
  }
  try {
    return {
      kind: format.kind,
      format: format.name,
      formatVersion: detectedVersion,
      ...format.parse(untrustedDocument)
    };
  } catch (error) {
    if (error.name === 'ZodError') {
      const issue = error.issues[0];
      const translated = getImportValidationMessage(issue, untrustedDocument);
      throw new ValidationError(translated.message, translated.helpTopic);
    }
    if (error instanceof ValidationError && !error.helpTopic) {
      error.helpTopic = getImportHelpTopic(error.message);
    }
    throw error;
  }
}

function normalizeFileMetadata(fileName, mimeType) {
  let decodedName;
  try {
    decodedName = decodeURIComponent(fileName || '');
  } catch {
    throw new ValidationError('El nombre del archivo no es válido.');
  }
  const safeName = decodedName.trim();
  if (!safeName || safeName.length > 255 || !safeName.toLowerCase().endsWith('.json')) {
    throw new ValidationError('Selecciona un archivo con extensión .json.');
  }
  if (mimeType && !['application/json', 'text/json', 'text/plain'].includes(mimeType.toLowerCase())) {
    throw new ValidationError('El tipo del archivo no corresponde a JSON.');
  }
  return { fileName: safeName, mimeType: mimeType || null };
}

function hashDocument(rawDocument) {
  return crypto.createHash('sha256').update(rawDocument, 'utf8').digest('base64url');
}

function signPreview(rawDocument, userId, workspaceId) {
  const payload = Buffer.from(JSON.stringify({
    hash: hashDocument(rawDocument),
    user_id: userId,
    workspace_id: workspaceId,
    expires_at: Date.now() + BOARD_IMPORT_TOKEN_LIFETIME_MS
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', config.jwt.secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyPreviewToken(token, rawDocument, userId, workspaceId) {
  const [payload, signature, extra] = String(token || '').split('.');
  if (!payload || !signature || extra) throw new ValidationError('La previsualización de importación no es válida.');
  const expected = crypto.createHmac('sha256', config.jwt.secret).update(payload).digest('base64url');
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
    throw new ValidationError('La previsualización de importación no es válida.');
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new ValidationError('La previsualización de importación no es válida.');
  }
  if (
    parsed.expires_at < Date.now()
    || parsed.user_id !== userId
    || parsed.workspace_id !== workspaceId
    || parsed.hash !== hashDocument(rawDocument)
  ) {
    throw new ValidationError('La previsualización expiró o el archivo cambió. Analízalo nuevamente.');
  }
}

function slugify(value) {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || 'tablero';
}

function getPreviewCounts(document, referenceCounts) {
  const fileAttachments = document.board.lists.flatMap((list) => list.cards)
    .flatMap((card) => card.attachments)
    .filter((attachment) => attachment.kind === 'file').length;
  return {
    lists: document.board.lists.length,
    cards: referenceCounts.cardCount,
    subjects: document.board.subjects.length,
    priorities: document.board.priorities.length,
    labels: document.board.labels.length,
    checklists: referenceCounts.checklistCount,
    checklistItems: referenceCounts.checklistItemCount,
    membersReferenced: document.board.members.length,
    attachmentsReferenced: referenceCounts.attachmentCount,
    nonPortableFiles: fileAttachments,
    comments: referenceCounts.commentCount,
    customFields: 0,
    dependencies: 0,
    resources: 0
  };
}

async function exportBoard(userId, boardId) {
  const board = await boardAccessService.authorizeBoard(
    userId,
    boardId,
    boardAccessService.BOARD_OPERATIONS.READ
  );
  const fileName = `${slugify(board.name)}-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    const exportData = await portabilityRepository.getExportData(boardId, userId);
    if (!exportData) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
    const document = buildExportDocument(exportData);
    const contents = `${JSON.stringify(document, null, 2)}\n`;
    if (Buffer.byteLength(contents, 'utf8') > MAX_BOARD_IMPORT_BYTES) {
      throw new ValidationError('El tablero supera el límite portable de 10 MB.');
    }
    await portabilityRepository.recordEvent({
      actorId: userId,
      sourceBoardId: boardId,
      operation: 'export',
      status: 'succeeded',
      fileName,
      formatName: BOARD_EXPORT_FORMAT,
      formatVersion: BOARD_EXPORT_VERSION
    });
    return { document, contents, fileName };
  } catch (error) {
    try {
      await portabilityRepository.recordEvent({
        actorId: userId,
        sourceBoardId: boardId,
        operation: 'export',
        status: 'failed',
        fileName,
        formatName: BOARD_EXPORT_FORMAT,
        formatVersion: BOARD_EXPORT_VERSION
      });
    } catch (auditError) {
      logger.warn('Board export audit could not be stored', { errorName: auditError.name });
    }
    throw error;
  }
}

async function previewImport(userId, workspaceId, rawDocument, fileMetadata) {
  const metadata = normalizeFileMetadata(fileMetadata.fileName, fileMetadata.mimeType);
  const parsedImport = parseImportDocument(rawDocument);
  if (parsedImport.kind === 'external_project') {
    return previewExternalProjectImport(userId, workspaceId, rawDocument, metadata, parsedImport);
  }
  if (parsedImport.kind === 'flexible_project') {
    return previewFlexibleProjectImport(userId, workspaceId, rawDocument, metadata, parsedImport);
  }
  const { document, counts: referenceCounts } = parsedImport;
  const membersWithEmail = document.board.members.filter((member) => member.email);
  const context = await portabilityRepository.getWorkspaceImportContext(
    userId,
    workspaceId,
    membersWithEmail.map((member) => member.email)
  );
  if (!context) {
    throw new NotFoundError('Espacio de trabajo no encontrado o no puedes crear tableros en él.');
  }
  const resolvedEmails = new Set(context.users.map((user) => user.email));
  const unresolvedMembers = membersWithEmail.filter(
    (member) => !resolvedEmails.has(member.email.toLowerCase())
  );
  const membersWithoutEmail = document.board.members.length - membersWithEmail.length;
  const counts = {
    ...getPreviewCounts(document, referenceCounts),
    membersResolved: membersWithEmail.length - unresolvedMembers.length,
    membersUnresolved: unresolvedMembers.length,
    membersWithoutEmail
  };
  const warnings = [];
  if (membersWithoutEmail > 0) {
    warnings.push(`${membersWithoutEmail} persona(s) no tienen correo. Se conservarán como referencia, pero no recibirán acceso al tablero.`);
  }
  if (unresolvedMembers.length > 0) {
    warnings.push(`${unresolvedMembers.length} miembro(s) no existen en el espacio y no serán asignados.`);
  }
  if (counts.nonPortableFiles > 0) {
    warnings.push(`${counts.nonPortableFiles} archivo(s) privado(s) solo contienen metadatos y no serán recreados.`);
  }
  if (document.board.settings.sourceVisibility !== 'private') {
    warnings.push('El tablero se importará como privado, independientemente de su visibilidad original.');
  }
  const proposedName = await portabilityRepository.findAvailableBoardName(workspaceId, document.board.name);
  return {
    file: { name: metadata.fileName, sizeBytes: Buffer.byteLength(rawDocument, 'utf8') },
    format: document.format,
    formatVersion: document.formatVersion,
    formatLabel: 'Exportación de DexFlow',
    detectionMessage: 'Exportación de DexFlow detectada. Se conservarán todos los datos compatibles.',
    exportedAt: document.exportedAt,
    sourceDateLabel: 'Exportado',
    boardName: document.board.name,
    proposedName,
    counts,
    warnings,
    mappingDecisions: [],
    canImport: true,
    previewToken: signPreview(rawDocument, userId, workspaceId)
  };
}

async function previewFlexibleProjectImport(userId, workspaceId, rawDocument, metadata, parsedImport) {
  const { document, counts: referenceCounts, warnings: importWarnings, normalized } = parsedImport;
  const membersWithEmail = document.board.members.filter((member) => member.email);
  const context = await portabilityRepository.getWorkspaceImportContext(
    userId,
    workspaceId,
    membersWithEmail.map((member) => member.email)
  );
  if (!context) {
    throw new NotFoundError('Espacio de trabajo no encontrado o no puedes crear tableros en él.');
  }
  const resolvedEmails = new Set(context.users.map((user) => user.email));
  const unresolvedMembers = membersWithEmail.filter(
    (member) => !resolvedEmails.has(member.email.toLowerCase())
  );
  const proposedName = await portabilityRepository.findAvailableBoardName(workspaceId, document.board.name);
  const counts = {
    ...getPreviewCounts(document, referenceCounts),
    membersResolved: membersWithEmail.length - unresolvedMembers.length,
    membersUnresolved: unresolvedMembers.length,
    membersWithoutEmail: document.board.members.length - membersWithEmail.length
  };
  const warnings = [...importWarnings];
  if (counts.membersWithoutEmail > 0) {
    warnings.push(`${counts.membersWithoutEmail} participante(s) no tienen correo y se conservarán solo como referencia.`);
  }
  if (unresolvedMembers.length > 0) {
    warnings.push(`${unresolvedMembers.length} participante(s) con correo no existen en el espacio seleccionado.`);
  }
  return {
    file: { name: metadata.fileName, sizeBytes: Buffer.byteLength(rawDocument, 'utf8') },
    format: normalized.format,
    formatVersion: normalized.formatVersion,
    formatLabel: 'Proyecto JSON flexible',
    detectionMessage: 'Proyecto generado por IA detectado. Revisa los campos que DexFlow podrá importar.',
    exportedAt: document.exportedAt,
    sourceDateLabel: 'Fecha de inicio',
    boardName: document.board.name,
    proposedName,
    counts,
    warnings,
    mappingDecisions: [],
    canImport: true,
    previewToken: signPreview(rawDocument, userId, workspaceId)
  };
}

async function previewExternalProjectImport(userId, workspaceId, rawDocument, metadata, parsedImport) {
  const { document, normalized } = parsedImport;
  const conversion = externalBoardImportService.buildNativeImportDocument(document);
  const portableReferenceCounts = validatePortableReferences(conversion.document);
  const portableCounts = getPreviewCounts(conversion.document, portableReferenceCounts);
  const memberEmails = normalized.members.map((member) => member.email).filter(Boolean);
  const context = await portabilityRepository.getWorkspaceImportContext(userId, workspaceId, memberEmails);
  if (!context) {
    throw new NotFoundError('Espacio de trabajo no encontrado o no puedes crear tableros en él.');
  }
  const resolvedEmails = new Set(context.users.map((user) => user.email));
  const membersWithEmail = normalized.members.filter((member) => member.email);
  const membersResolved = membersWithEmail.filter((member) => resolvedEmails.has(member.email)).length;
  const membersWithoutEmail = normalized.members.length - membersWithEmail.length;
  const membersUnresolved = membersWithEmail.length - membersResolved;
  const proposedName = await portabilityRepository.findAvailableBoardName(workspaceId, normalized.board.name);
  const counts = {
    ...normalized.counts,
    lists: portableCounts.lists,
    cards: portableCounts.cards,
    labels: portableCounts.labels,
    checklists: portableCounts.checklists,
    checklistItems: portableCounts.checklistItems,
    comments: portableCounts.comments,
    attachmentsReferenced: portableCounts.attachmentsReferenced,
    nonPortableFiles: portableCounts.nonPortableFiles,
    membersResolved,
    membersUnresolved,
    membersWithoutEmail
  };
  const warnings = [...conversion.warnings];
  if (counts.nonPortableFiles > 0) {
    warnings.push(`${counts.nonPortableFiles} archivo(s) sin contenido portable conservarán solo sus metadatos.`);
  }
  if (membersWithoutEmail > 0) {
    warnings.push(`${membersWithoutEmail} participante(s) no tienen correo y no pueden vincularse automáticamente.`);
  }
  if (membersUnresolved > 0) {
    warnings.push(`${membersUnresolved} participante(s) con correo no existen en el espacio seleccionado.`);
  }
  return {
    file: { name: metadata.fileName, sizeBytes: Buffer.byteLength(rawDocument, 'utf8') },
    format: normalized.format,
    formatVersion: normalized.formatVersion,
    formatLabel: 'Proyecto externo compatible',
    detectionMessage: 'Formato de proyecto externo detectado. Revisa el mapeo y las advertencias.',
    exportedAt: `${normalized.revisionDate}T00:00:00.000Z`,
    sourceDateLabel: 'Revisión',
    boardName: normalized.board.name,
    proposedName,
    counts,
    warnings,
    mappingDecisions: externalBoardImportService.getExternalMappingDecisions(),
    mappingTitle: 'Mapeo que se aplicará',
    canImport: true,
    previewToken: signPreview(rawDocument, userId, workspaceId)
  };
}

async function importBoard(userId, workspaceId, rawDocument, previewToken, fileMetadata) {
  let metadata;
  let document;
  let formatName;
  let formatVersion;
  try {
    metadata = normalizeFileMetadata(fileMetadata.fileName, fileMetadata.mimeType);
    const parsedImport = parseImportDocument(rawDocument);
    formatName = parsedImport.format;
    formatVersion = parsedImport.formatVersion;
    verifyPreviewToken(previewToken, rawDocument, userId, workspaceId);
    const conversion = parsedImport.kind === 'external_project'
      ? externalBoardImportService.buildNativeImportDocument(parsedImport.document)
      : parsedImport.kind === 'flexible_project'
        ? {
          document: parsedImport.document,
          projectReferences: parsedImport.projectReferences,
          warnings: parsedImport.warnings
        }
        : null;
    document = conversion?.document || parsedImport.document;
    const referenceCounts = conversion
      ? validatePortableReferences(document)
      : parsedImport.counts;
    const result = await portabilityRepository.createImportedBoard(userId, workspaceId, document, {
      fileName: metadata.fileName,
      formatName,
      formatVersion,
      projectReferences: conversion?.projectReferences || null
    });
    if (!result) {
      throw new NotFoundError('Espacio de trabajo no encontrado o no puedes crear tableros en él.');
    }
    const resolvedReferences = new Set(result.resolvedMemberReferenceIds);
    const membersWithoutEmail = document.board.members.filter((member) => !member.email);
    const unresolvedMembers = document.board.members.filter(
      (member) => member.email && !resolvedReferences.has(member.externalId)
    );
    const counts = getPreviewCounts(document, referenceCounts);
    const warnings = [...(conversion?.warnings || [])];
    if (unresolvedMembers.length > 0) {
      warnings.push(`${unresolvedMembers.length} miembro(s) no pudieron vincularse y se omitieron.`);
    }
    if (membersWithoutEmail.length > 0) {
      warnings.push(`${membersWithoutEmail.length} persona(s) sin correo se conservaron como referencia y no recibieron acceso al tablero.`);
    }
    if (counts.nonPortableFiles > 0) {
      warnings.push(`${counts.nonPortableFiles} archivo(s) privado(s) no se recrearon.`);
    }
    return {
      board: result.board,
      counts: {
        ...result.counts,
        membersLinked: result.resolvedMemberReferenceIds.length,
        membersSkipped: unresolvedMembers.length + membersWithoutEmail.length,
        privateFilesSkipped: counts.nonPortableFiles
      },
      warnings
    };
  } catch (error) {
    try {
      await portabilityRepository.recordEvent({
        actorId: userId,
        operation: 'import',
        status: 'failed',
        fileName: metadata?.fileName || null,
        formatName: formatName || null,
        formatVersion: formatVersion || document?.formatVersion || null
      });
    } catch (auditError) {
      logger.warn('Board import audit could not be stored', { errorName: auditError.name });
    }
    throw error;
  }
}

module.exports = {
  buildExportDocument,
  importFormats,
  validateJsonComplexity,
  parseImportDocument,
  validatePortableReferences,
  normalizeFileMetadata,
  signPreview,
  verifyPreviewToken,
  exportBoard,
  previewImport,
  importBoard
};
