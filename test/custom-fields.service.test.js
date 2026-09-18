const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const customFieldsRepository = require('../src/repositories/custom-fields.repository');
const projectsRepository = require('../src/repositories/projects.repository');
const customFieldsService = require('../src/services/custom-fields.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function allowBoard(context, role = 'owner') {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    owner_id: role === 'owner' ? userId : 1,
    role,
    is_archived: false
  }));
}

function createTransaction(context) {
  const statements = [];
  const client = {
    async query(statement) {
      statements.push(statement);
      return { rows: [], rowCount: 0 };
    },
    release() {
      statements.push('RELEASE');
    }
  };
  replaceMethod(context, pool, 'connect', async () => client);
  return { client, statements };
}

function definition(overrides = {}) {
  return {
    id: '31',
    name: 'Avance',
    field_type: 'number',
    is_required: false,
    min_value: 0,
    max_value: 100,
    options: [],
    ...overrides
  };
}

test('viewers can read custom field definitions without management access', async (context) => {
  allowBoard(context, 'viewer');
  replaceMethod(context, customFieldsRepository, 'listDefinitions', async () => [definition()]);

  const result = await customFieldsService.listDefinitions(7, 12);

  assert.equal(result.can_manage, false);
  assert.equal(result.items[0].name, 'Avance');
});

test('custom field values validate every supported type', () => {
  assert.equal(customFieldsService.normalizeValue(' Texto ', definition({ field_type: 'text' })), 'Texto');
  assert.equal(customFieldsService.normalizeValue(25, definition()), 25);
  assert.equal(customFieldsService.normalizeValue('2026-09-17', definition({ field_type: 'date' })), '2026-09-17');
  assert.equal(customFieldsService.normalizeValue('active', definition({
    field_type: 'select',
    options: [{ option_value: 'active' }]
  })), 'active');
  assert.deepEqual(customFieldsService.normalizeValue(['a', 'b'], definition({
    field_type: 'multi_select',
    options: [{ option_value: 'a' }, { option_value: 'b' }]
  })), ['a', 'b']);
  assert.deepEqual(customFieldsService.normalizeValue(
    { amount: 12.5, currency: 'USD' },
    definition({ field_type: 'currency' })
  ), { amount: 12.5, currency: 'USD' });
  assert.equal(customFieldsService.normalizeValue(44, definition({ field_type: 'member' })), 44);
  assert.deepEqual(customFieldsService.normalizeValue([44, 45], definition({ field_type: 'members' })), [44, 45]);
});

test('custom field values reject limits, invalid options and empty required values', () => {
  assert.throws(
    () => customFieldsService.normalizeValue(101, definition()),
    /no puede ser mayor/
  );
  assert.throws(
    () => customFieldsService.normalizeValue('missing', definition({
      field_type: 'select',
      options: [{ option_value: 'active' }]
    })),
    /opción no permitida/
  );
  assert.throws(
    () => customFieldsService.normalizeValue(null, definition({ is_required: true })),
    /obligatorio/
  );
  assert.throws(
    () => customFieldsService.normalizeValue('2026-02-31', definition({ field_type: 'date' })),
    /fecha válida/
  );
});

test('member updates validate project scope and store an auditable transaction', async (context) => {
  allowBoard(context, 'member');
  const { client, statements } = createTransaction(context);
  replaceMethod(context, customFieldsRepository, 'findTask', async () => ({ id: 8 }));
  replaceMethod(context, customFieldsRepository, 'findDefinitions', async () => [
    definition({ id: '31', name: 'Responsables', field_type: 'members' })
  ]);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => ['44', '45']);
  const stored = [];
  replaceMethod(context, customFieldsRepository, 'upsertValue', async (...input) => {
    stored.push(input.slice(0, 5));
  });
  replaceMethod(context, customFieldsRepository, 'listCardValues', async () => [
    { id: '31', value: [44, 45] }
  ]);
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input, database) => {
    activity = input;
    assert.equal(database, client);
  });

  const result = await customFieldsService.updateCardValues(7, 12, 8, [
    { field_id: 31, value: [44, 45] }
  ]);

  assert.deepEqual(stored[0].slice(0, 5), [12, 8, 31, [44, 45], 7]);
  assert.deepEqual(activity, {
    boardId: 12,
    taskId: 8,
    actorId: 7,
    action: 'card.custom_fields_updated',
    metadata: { field_ids: [31] }
  });
  assert.deepEqual(result, [{ id: '31', value: [44, 45] }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('custom field updates reject fields and participants outside the board', async (context) => {
  allowBoard(context, 'member');
  replaceMethod(context, customFieldsRepository, 'findTask', async () => ({ id: 8 }));
  replaceMethod(context, customFieldsRepository, 'findDefinitions', async () => [
    definition({ id: '31', field_type: 'member' })
  ]);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => []);

  await assert.rejects(
    customFieldsService.updateCardValues(7, 12, 8, [{ field_id: 31, value: 99 }]),
    /no pertenece al proyecto/
  );

  replaceMethod(context, customFieldsRepository, 'findDefinitions', async () => []);
  await assert.rejects(
    customFieldsService.updateCardValues(7, 12, 8, [{ field_id: 31, value: 50 }]),
    /no pertenece al tablero/
  );
});

test('viewer cannot update card custom fields', async (context) => {
  allowBoard(context, 'viewer');
  let taskChecked = false;
  replaceMethod(context, customFieldsRepository, 'findTask', async () => {
    taskChecked = true;
  });

  await assert.rejects(
    customFieldsService.updateCardValues(7, 12, 8, []),
    (error) => error.statusCode === 403
  );
  assert.equal(taskChecked, false);
});
