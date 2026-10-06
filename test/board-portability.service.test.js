const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const service = require('../src/services/board-portability.service');
const portabilityRepository = require('../src/repositories/board-portability.repository');
const pool = require('../src/config/database');

function exportFixture() {
  return {
    board: {
      id: 99,
      name: 'Proyecto Ñandú',
      description: 'Contenido portable',
      visibility: 'workspace',
      created_at: '2026-09-01T12:00:00.000Z'
    },
    columns: [{ id: 10, name: 'Pendiente', color: '#123456', is_done: false, position_order: 0 }],
    subjects: [{ id: 20, name: 'Producto', color: '#234567' }],
    priorities: [{ id: 30, name: 'Alta', color: '#e2445c', icon: '!', level: 3 }],
    labels: [{ id: 40, name: 'Cliente', color: '#345678' }],
    members: [
      { user_id: 2, name: 'Beatriz', email: 'BEA@example.test' },
      { user_id: 1, name: 'Álvaro', email: 'alvaro@example.test' }
    ],
    settings: {
      background_type: 'color',
      background_value: '#181b34',
      background_opacity: 80,
      color_rules_enabled: true,
      last_view: 'kanban',
      custom_image_url: 'https://private.example/background.png'
    },
    colorRules: [{ target: 'subject', column_name: 'Materia', value_text: 'Producto', color: '#456789' }],
    tasks: [{
      id: 50,
      column_id: 10,
      name: 'Preparar entrega',
      description: 'Incluye caracteres: áéíóú 🚀',
      notes: 'No se usa',
      position_order: 0,
      subject_id: 20,
      priority_id: 30,
      assignee: 'Legado',
      start_at: '2026-09-02T12:00:00.000Z',
      due_at: '2026-09-03T12:00:00.000Z',
      timezone: 'America/Guayaquil',
      reminder_minutes_before: 30,
      completed_at: null,
      deleted_at: null,
      cover_color: '#567890',
      cover_attachment_id: '81',
      address_text: 'Plaza Grande, Quito',
      location_name: 'Plaza Grande',
      latitude: '-0.220164',
      longitude: '-78.512327'
    }],
    cardMembers: [{ task_id: 50, user_id: 2 }],
    cardLabels: [{ task_id: 50, label_id: 40 }],
    checklists: [{ id: 60, task_id: 50, title: 'Validación', position_order: 0 }],
    checklistItems: [{
      id: 70,
      checklist_id: 60,
      title: 'Revisar',
      position_order: 0,
      is_completed: true,
      due_at: null,
      assignee_id: 1
    }],
    attachments: [
      { id: '80', task_id: 50, kind: 'external_link', display_name: 'Documento', external_url: 'https://example.test/doc' },
      {
        id: '81',
        task_id: 50,
        kind: 'file',
        display_name: 'privado.pdf',
        mime_type: 'application/pdf',
        size_bytes: '1234',
        provider_key: 'must-never-leak',
        provider_asset_id: 'also-private'
      }
    ],
    comments: [{
      id: '90',
      task_id: 50,
      content: 'Revisado por @Beatriz',
      author_id: 1,
      author_name: 'Álvaro',
      author_email: 'alvaro@example.test',
      created_at: '2026-09-02T14:00:00.000Z',
      updated_at: '2026-09-02T14:00:00.000Z',
      source_author_name: null,
      source_author_email: null,
      source_created_at: null
    }],
    commentMentions: [{ comment_id: '90', mentioned_user_id: 2 }]
  };
}

test.after(async () => pool.end());

test('export builds a deterministic, portable document without storage secrets', () => {
  const exportedAt = new Date('2026-09-17T10:00:00.000Z');
  const document = service.buildExportDocument(exportFixture(), exportedAt);
  const serialized = JSON.stringify(document);

  assert.equal(document.format, 'dexflow-board');
  assert.equal(document.formatVersion, '1.0');
  assert.equal(document.board.lists[0].externalId, 'list_1');
  assert.equal(document.board.lists[0].cards[0].externalId, 'card_1');
  assert.deepEqual(document.board.members.map((member) => member.email), [
    'alvaro@example.test',
    'bea@example.test'
  ]);
  assert.equal(document.board.lists[0].cards[0].attachments[1].portable, false);
  assert.equal(document.board.lists[0].cards[0].attachments[1].isCover, true);
  assert.equal(document.board.lists[0].cards[0].attachments[1].url, null);
  assert.equal(serialized.includes('must-never-leak'), false);
  assert.equal(serialized.includes('also-private'), false);
  assert.equal(serialized.includes('custom_image_url'), false);
  assert.equal(serialized.includes('"id":99'), false);
});

test('parser validates references, duplicates, unknown fields and versions', () => {
  const valid = service.buildExportDocument(exportFixture(), new Date('2026-09-17T10:00:00.000Z'));
  assert.equal(service.parseImportDocument(JSON.stringify(valid)).counts.cardCount, 1);

  const missingLabel = structuredClone(valid);
  missingLabel.board.lists[0].cards[0].labelIds = ['missing_label'];
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(missingLabel)),
    /etiqueta inexistente/
  );

  const duplicateId = structuredClone(valid);
  duplicateId.board.labels[0].externalId = duplicateId.board.subjects[0].externalId;
  duplicateId.board.lists[0].cards[0].labelIds = [duplicateId.board.subjects[0].externalId];
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(duplicateId)),
    /identificadores portables.*duplicados/
  );

  const extraProperty = structuredClone(valid);
  extraProperty.board.lists[0].cards[0].databaseId = 123;
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(extraProperty)),
    /Revisa una de las listas o tarjetas/
  );

  const unsafeBackground = structuredClone(valid);
  unsafeBackground.board.settings.backgroundType = 'gradient';
  unsafeBackground.board.settings.backgroundValue = 'url(https://tracker.example/pixel)';
  assert.throws(() => service.parseImportDocument(JSON.stringify(unsafeBackground)), /fondo del tablero no es válido/);

  const futureVersion = structuredClone(valid);
  futureVersion.formatVersion = '2.0';
  assert.throws(() => service.parseImportDocument(JSON.stringify(futureVersion)), /versión 2.0/);
});

test('parser rejects broken and incomplete JSON without modifying data', () => {
  assert.throws(() => service.parseImportDocument('{"format":'), /JSON válido/);
  assert.throws(
    () => service.parseImportDocument(JSON.stringify({ format: 'dexflow-board' })),
    /proyecto que DexFlow pueda reconocer/
  );

  let deeplyNested = { format: 'dexflow-board', formatVersion: '1.0' };
  for (let level = 0; level < 60; level += 1) deeplyNested = { nested: deeplyNested };
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(deeplyNested)),
    /profundidad permitida/
  );
});

test('format accepts empty and multiple ordered lists, cards and checklists', () => {
  const base = service.buildExportDocument(exportFixture(), new Date('2026-09-17T10:00:00.000Z'));
  const empty = structuredClone(base);
  empty.board.lists = [];
  assert.equal(service.parseImportDocument(JSON.stringify(empty)).counts.cardCount, 0);

  const multiple = structuredClone(base);
  const secondList = structuredClone(multiple.board.lists[0]);
  secondList.externalId = 'list_2';
  secondList.name = 'Finalizado';
  secondList.position = 1;
  const secondCard = secondList.cards[0];
  secondCard.externalId = 'card_2';
  secondCard.checklists[0].externalId = 'checklist_2';
  secondCard.checklists[0].items[0].externalId = 'checklist_item_2';
  secondCard.attachments[0].externalId = 'attachment_3';
  secondCard.attachments[1].externalId = 'attachment_4';
  secondCard.comments[0].externalId = 'comment_2';
  multiple.board.lists.push(secondList);
  const parsed = service.parseImportDocument(JSON.stringify(multiple));
  assert.equal(parsed.counts.cardCount, 2);
  assert.equal(parsed.counts.checklistCount, 2);

  const longDescription = structuredClone(base);
  longDescription.board.lists[0].cards[0].description = 'x'.repeat(20001);
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(longDescription)),
    /Revisa una de las listas o tarjetas/
  );
});

test('native imports retain people without email as references and explain malformed member emails', async () => {
  const document = service.buildExportDocument(exportFixture(), new Date('2026-09-17T10:00:00.000Z'));
  document.board.members[0].email = null;
  assert.doesNotThrow(() => service.parseImportDocument(JSON.stringify(document)));

  const originalGetContext = portabilityRepository.getWorkspaceImportContext;
  const originalFindName = portabilityRepository.findAvailableBoardName;
  portabilityRepository.getWorkspaceImportContext = async (_userId, _workspaceId, emails) => {
    assert.deepEqual(emails, ['bea@example.test']);
    return { workspace: { id: 4 }, users: [] };
  };
  portabilityRepository.findAvailableBoardName = async () => 'Proyecto importado';
  try {
    const preview = await service.previewImport(7, 4, JSON.stringify(document), {
      fileName: 'proyecto.json',
      mimeType: 'application/json'
    });
    assert.equal(preview.counts.membersWithoutEmail, 1);
    assert.match(preview.warnings.join(' '), /como referencia/);
  } finally {
    portabilityRepository.getWorkspaceImportContext = originalGetContext;
    portabilityRepository.findAvailableBoardName = originalFindName;
  }

  const invalidEmail = structuredClone(document);
  invalidEmail.board.members[0].email = 'correo-invalido';
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(invalidEmail)),
    (error) => error.helpTopic === 'members'
      && /correo electrónico.*no es válido/.test(error.message)
      && !error.message.includes('board.members')
      && !error.message.includes('expected string')
  );
});

test('preview tokens are bound to the exact file, user and workspace', () => {
  const raw = JSON.stringify(service.buildExportDocument(
    exportFixture(),
    new Date('2026-09-17T10:00:00.000Z')
  ));
  const token = service.signPreview(raw, 7, 11);

  assert.doesNotThrow(() => service.verifyPreviewToken(token, raw, 7, 11));
  assert.throws(() => service.verifyPreviewToken(token, `${raw}\n`, 7, 11), /archivo cambió/);
  assert.throws(() => service.verifyPreviewToken(token, raw, 8, 11), /expiró/);
  assert.throws(() => service.verifyPreviewToken(`${token}x`, raw, 7, 11), /no es válida/);
});

test('file metadata only accepts JSON names and safe MIME types', () => {
  assert.deepEqual(
    service.normalizeFileMetadata('Proyecto%20%C3%91.json', 'application/json'),
    { fileName: 'Proyecto Ñ.json', mimeType: 'application/json' }
  );
  assert.throws(() => service.normalizeFileMetadata('tablero.txt', 'text/plain'), /extensión .json/);
  assert.throws(() => service.normalizeFileMetadata('tablero.json', 'text/html'), /tipo del archivo/);
});

test('documented external project example is detected and normalized without importing it', () => {
  const example = fs.readFileSync(
    path.join(__dirname, 'fixtures', 'kanban-import-v1.1.json'),
    'utf8'
  );
  const parsed = service.parseImportDocument(example);
  assert.equal(parsed.kind, 'external_project');
  assert.equal(parsed.format, 'kanban_import_v1');
  assert.equal(parsed.formatVersion, '1.1');
  assert.equal(parsed.normalized.counts.lists, 7);
  assert.equal(parsed.normalized.counts.cards, 58);
  assert.equal(parsed.normalized.counts.dependencies, 63);
});

test('the DexFlow example file is a valid native import with reference-only members', () => {
  const example = fs.readFileSync(
    path.join(__dirname, '..', 'docs', 'import_examples', 'dexflow-board-v1.example.json'),
    'utf8'
  );
  const parsed = service.parseImportDocument(example);
  assert.equal(parsed.kind, 'native');
  assert.equal(parsed.counts.cardCount, 66);
  assert.equal(parsed.document.board.members.some((member) => member.email === null), true);
});

test('external strict parser rejects unknown fields and broken references', () => {
  const example = JSON.parse(fs.readFileSync(
    path.join(__dirname, 'fixtures', 'kanban-import-v1.1.json'),
    'utf8'
  ));

  const futureVersion = structuredClone(example);
  futureVersion.schema.version = '2.0';
  const flexibleVersion = service.parseImportDocument(JSON.stringify(futureVersion));
  assert.equal(flexibleVersion.kind, 'flexible_project');
  assert.equal(flexibleVersion.formatVersion, '2.0');

  const extraProperty = structuredClone(example);
  extraProperty.members[0].is_admin = true;
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(extraProperty)),
    /El archivo tiene un dato que DexFlow no puede usar/
  );

  const missingPhase = structuredClone(example);
  missingPhase.cards[0].phase_id = 'missing_phase';
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(missingPhase)),
    /fase inexistente/
  );

  const duplicateMember = structuredClone(example);
  duplicateMember.members[1].id = duplicateMember.members[0].id;
  assert.throws(
    () => service.parseImportDocument(JSON.stringify(duplicateMember)),
    /participantes.*duplicados/
  );
});

test('external project preview enables a signed import without invoking a write', async () => {
  const originalGetContext = portabilityRepository.getWorkspaceImportContext;
  const originalFindName = portabilityRepository.findAvailableBoardName;
  const originalCreateBoard = portabilityRepository.createImportedBoard;
  let writeCalls = 0;
  portabilityRepository.getWorkspaceImportContext = async () => ({ workspace: { id: 4 }, users: [] });
  portabilityRepository.findAvailableBoardName = async () => 'Proyecto externo';
  portabilityRepository.createImportedBoard = async () => {
    writeCalls += 1;
    throw new Error('La previsualización no debe escribir');
  };

  try {
    const rawDocument = fs.readFileSync(
      path.join(__dirname, 'fixtures', 'kanban-import-v1.1.json'),
      'utf8'
    );
    const preview = await service.previewImport(7, 4, rawDocument, {
      fileName: 'proyecto.json',
      mimeType: 'application/json'
    });

    assert.equal(preview.canImport, true);
    assert.equal(typeof preview.previewToken, 'string');
    assert.equal(preview.counts.cards, 58);
    assert.equal(preview.counts.checklists, 109);
    assert.equal(preview.mappingDecisions.length, 4);
    assert.equal(preview.mappingDecisions.every((decision) => decision.selectedOption), true);
    assert.equal(writeCalls, 0);
  } finally {
    portabilityRepository.getWorkspaceImportContext = originalGetContext;
    portabilityRepository.findAvailableBoardName = originalFindName;
    portabilityRepository.createImportedBoard = originalCreateBoard;
  }
});

test('confirmed external project import converts data and passes safe project references', async () => {
  const originalCreateBoard = portabilityRepository.createImportedBoard;
  let repositoryInput;
  portabilityRepository.createImportedBoard = async (...input) => {
    repositoryInput = input;
    return {
      board: { id: 81, name: 'Proyecto importado' },
      resolvedMemberReferenceIds: [],
      counts: {
        lists: 7,
        cards: 58,
        labels: 12,
        checklists: 109,
        checklistItems: 622,
        externalLinks: 0,
        comments: 0,
        projectParticipants: 5,
        projectAssignments: 200
      }
    };
  };

  try {
    const rawDocument = fs.readFileSync(
      path.join(__dirname, 'fixtures', 'kanban-import-v1.1.json'),
      'utf8'
    );
    const previewToken = service.signPreview(rawDocument, 7, 4);
    const result = await service.importBoard(7, 4, rawDocument, previewToken, {
      fileName: 'proyecto.json',
      mimeType: 'application/json'
    });

    assert.equal(result.board.id, 81);
    assert.equal(repositoryInput[2].format, 'dexflow-board');
    assert.equal(repositoryInput[2].board.lists.length, 7);
    assert.equal(repositoryInput[3].formatName, 'kanban_import_v1');
    assert.equal(repositoryInput[3].formatVersion, '1.1');
    assert.equal(repositoryInput[3].projectReferences.participants.length, 5);
    assert.equal(repositoryInput[3].projectReferences.cardAssignments.length, 200);
    assert.equal(repositoryInput[3].projectReferences.cardDependencies.length, 63);
    assert.equal(repositoryInput[3].projectReferences.resources.length, 8);
    assert.equal(repositoryInput[3].projectReferences.cardResources.length, 234);
    assert.equal(repositoryInput[3].projectReferences.cardFinancials.length, 53);
    assert.equal(repositoryInput[3].projectReferences.sprintFinancials.length, 1);
    assert.equal(repositoryInput[3].projectReferences.views.length, 8);
    assert.equal(repositoryInput[3].projectReferences.policies.length, 2);
    assert.equal(repositoryInput[3].projectReferences.automations.length, 4);
    assert.doesNotMatch(result.warnings.join(' '), /dependencia\(s\) se omitirán/);
  } finally {
    portabilityRepository.createImportedBoard = originalCreateBoard;
  }
});
