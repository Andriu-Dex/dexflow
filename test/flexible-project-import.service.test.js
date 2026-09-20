const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const portabilityService = require('../src/services/board-portability.service');
const portabilityRepository = require('../src/repositories/board-portability.repository');

function readFixture() {
  return fs.readFileSync(path.join(__dirname, 'fixtures', 'ai-project-v2.json'), 'utf8');
}

test('flexible project import accepts the AI-generated 2.0 document without forcing its version', () => {
  const parsed = portabilityService.parseImportDocument(readFixture());

  assert.equal(parsed.kind, 'flexible_project');
  assert.equal(parsed.format, 'ai-project-json');
  assert.equal(parsed.formatVersion, '2.0');
  assert.equal(parsed.document.board.lists.length, 7);
  assert.equal(parsed.counts.cardCount, 61);
  assert.ok(parsed.projectReferences.sprints.length > 0);
  assert.ok(parsed.projectReferences.cardDependencies.length > 0);
  assert.equal(parsed.warnings.some((warning) => /permisos.*automatizaciones/i.test(warning)), true);
});

test('flexible project import accepts aliases and an arbitrary schema version', () => {
  const document = {
    schema: { name: 'any-ai-output', version: '2026.09', format: 'json' },
    board: { name: 'Proyecto de ejemplo' },
    phases: [{ id: 'analysis', name: 'Análisis' }],
    tasks: [{
      id: 'task_1',
      list_id: 'analysis',
      title: 'Definir alcance',
      start_date: '2026-09-18',
      end_date: '2026-09-19',
      labels: ['Planificación']
    }]
  };

  const parsed = portabilityService.parseImportDocument(JSON.stringify(document));

  assert.equal(parsed.kind, 'flexible_project');
  assert.equal(parsed.formatVersion, '2026.09');
  assert.equal(parsed.document.board.lists[0].name, 'Análisis');
  assert.equal(parsed.document.board.lists[0].cards[0].name, 'Definir alcance');
});

test('flexible project import rejects missing structure, foreign lists and cycles', () => {
  assert.throws(
    () => portabilityService.parseImportDocument(JSON.stringify({ project: { name: 'Vacío' } })),
    /proyecto que DexFlow pueda reconocer/
  );

  const foreignList = {
    project: { name: 'Proyecto' },
    columns: [{ id: 'one', name: 'Uno' }],
    cards: [{ id: 'card_one', column_id: 'missing', title: 'Tarjeta' }]
  };
  assert.throws(
    () => portabilityService.parseImportDocument(JSON.stringify(foreignList)),
    /lista inexistente/
  );

  const cyclic = {
    project: { name: 'Proyecto' },
    columns: [{ id: 'one', name: 'Uno' }],
    cards: [
      { id: 'card_one', wbs: '1', column_id: 'one', title: 'Uno', predecessors_wbs: ['2'] },
      { id: 'card_two', wbs: '2', column_id: 'one', title: 'Dos', predecessors_wbs: ['1'] }
    ]
  };
  assert.throws(
    () => portabilityService.parseImportDocument(JSON.stringify(cyclic)),
    /contienen un ciclo/
  );
});

test('flexible project preview and import preserve the signed confirmation flow', async () => {
  const originalGetContext = portabilityRepository.getWorkspaceImportContext;
  const originalFindName = portabilityRepository.findAvailableBoardName;
  const originalCreateBoard = portabilityRepository.createImportedBoard;
  const rawDocument = readFixture();
  let repositoryInput;
  portabilityRepository.getWorkspaceImportContext = async () => ({ workspace: { id: 4 }, users: [] });
  portabilityRepository.findAvailableBoardName = async () => 'Proyecto flexible';
  portabilityRepository.createImportedBoard = async (...input) => {
    repositoryInput = input;
    return {
      board: { id: 91, name: 'Proyecto flexible' },
      resolvedMemberReferenceIds: [],
      counts: { lists: 7, cards: 61, labels: 14, checklists: 0, checklistItems: 0 }
    };
  };

  try {
    const preview = await portabilityService.previewImport(7, 4, rawDocument, {
      fileName: 'proyecto-ia.json', mimeType: 'application/json'
    });
    const result = await portabilityService.importBoard(7, 4, rawDocument, preview.previewToken, {
      fileName: 'proyecto-ia.json', mimeType: 'application/json'
    });

    assert.equal(preview.formatLabel, 'Proyecto JSON flexible');
    assert.equal(preview.canImport, true);
    assert.equal(result.board.id, 91);
    assert.equal(repositoryInput[3].formatName, 'ai-project-json');
    assert.equal(repositoryInput[3].formatVersion, '2.0');
    assert.equal(repositoryInput[3].projectReferences.cardDependencies.length > 0, true);
    assert.equal(repositoryInput[3].projectReferences.automations.length, 0);
  } finally {
    portabilityRepository.getWorkspaceImportContext = originalGetContext;
    portabilityRepository.findAvailableBoardName = originalFindName;
    portabilityRepository.createImportedBoard = originalCreateBoard;
  }
});
