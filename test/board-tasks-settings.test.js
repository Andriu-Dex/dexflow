const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const boardAccessService = require('../src/services/board-access.service');
const columnsRepository = require('../src/repositories/columns.repository');
const catalogsRepository = require('../src/repositories/catalogs.repository');
const activitiesRepository = require('../src/repositories/activities.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const settingsRepository = require('../src/repositories/settings.repository');
const tasksService = require('../src/services/tasks.service');
const settingsService = require('../src/services/settings.service');
const { ForbiddenError } = require('../src/errors/AppError');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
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
  return statements;
}

function taskInput() {
  return {
    name: 'Preparar entrega',
    notes: '',
    due_date: null,
    assignee: '',
    column_id: 10,
    subject_id: 20,
    priority_id: 30
  };
}

test('board-scoped task creation authorizes and validates every relationship in the same board', async (context) => {
  const calls = [];
  const statements = createTransaction(context);
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (...input) => {
    calls.push(['authorize', ...input]);
  });
  replaceMethod(context, columnsRepository, 'findById', async (...input) => {
    calls.push(['column', ...input]);
    return { id: 10, board_id: 12 };
  });
  replaceMethod(context, catalogsRepository, 'findSubjectById', async (...input) => {
    calls.push(['subject', ...input]);
    return { id: 20, board_id: 12 };
  });
  replaceMethod(context, catalogsRepository, 'findPriorityById', async (...input) => {
    calls.push(['priority', ...input]);
    return { id: 30, board_id: 12 };
  });
  replaceMethod(context, tasksRepository, 'create', async (...input) => {
    calls.push(['create', ...input.slice(0, 3)]);
    return { id: 40, board_id: 12 };
  });
  replaceMethod(context, activitiesRepository, 'create', async () => null);

  await tasksService.createTask(7, taskInput(), 12);

  assert.deepEqual(calls, [
    ['authorize', 7, 12, 'write'],
    ['column', 7, 10, 12],
    ['subject', 7, 20, 12],
    ['priority', 7, 30, 12],
    ['create', 7, taskInput(), 12]
  ]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('a denied board task mutation never validates or writes relationships', async (context) => {
  let repositoryCalled = false;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => {
    throw new ForbiddenError('Tu rol no permite realizar esta acción.');
  });
  replaceMethod(context, columnsRepository, 'findById', async () => {
    repositoryCalled = true;
  });
  replaceMethod(context, tasksRepository, 'create', async () => {
    repositoryCalled = true;
  });

  await assert.rejects(
    tasksService.createTask(7, taskInput(), 12),
    (error) => error.statusCode === 403
  );
  assert.equal(repositoryCalled, false);
});

test('board settings use read and write policies and preserve user scope', async (context) => {
  const calls = [];
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (...input) => {
    calls.push(['authorize', ...input]);
    return { subject_label: 'Categoría' };
  });
  replaceMethod(context, settingsRepository, 'findForUser', async (...input) => {
    calls.push(['find', ...input]);
    return { preferences: null, color_rules: [] };
  });
  replaceMethod(context, settingsRepository, 'upsert', async (...input) => {
    calls.push(['upsert', ...input]);
    return input[2];
  });

  const settings = {
    background_type: 'default',
    background_value: null,
    background_opacity: 85,
    custom_image_url: null,
    color_rules_enabled: false
  };
  assert.equal((await settingsService.getSettings(7, 12)).subject_label, 'Categoría');
  await settingsService.updateSettings(7, 12, settings);

  assert.deepEqual(calls, [
    ['authorize', 7, 12, 'read'],
    ['find', 7, 12],
    ['authorize', 7, 12, 'write'],
    ['upsert', 7, 12, settings]
  ]);
});

test('task repositories filter board-scoped reads by board id', async (context) => {
  const queries = [];
  replaceMethod(context, pool, 'query', async (sql, parameters) => {
    queries.push({ sql: sql.replace(/\s+/g, ' ').trim(), parameters });
    return { rows: [], rowCount: 0 };
  });

  await tasksRepository.findAllActive(7, 12);
  await tasksRepository.findById(7, 40, 12);

  assert.equal(queries.every((query) => query.sql.includes('board_id')), true);
  assert.equal(queries.every((query) => query.parameters.includes(12)), true);
  assert.equal(queries.every((query) => !query.sql.includes('t.user_id = $1')), true);
});
