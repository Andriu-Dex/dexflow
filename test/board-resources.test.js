const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const boardAccessService = require('../src/services/board-access.service');
const columnsRepository = require('../src/repositories/columns.repository');
const catalogsRepository = require('../src/repositories/catalogs.repository');
const columnsService = require('../src/services/columns.service');
const catalogsService = require('../src/services/catalogs.service');
const { ForbiddenError } = require('../src/errors/AppError');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

test('board-scoped column reads authorize and pass board id to the repository', async (context) => {
  const calls = [];
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (...input) => {
    calls.push(['authorize', ...input]);
  });
  replaceMethod(context, columnsRepository, 'findAll', async (...input) => {
    calls.push(['find', ...input]);
    return [{ id: 4, board_id: 12 }];
  });

  const columns = await columnsService.getAllColumns(7, 12);

  assert.deepEqual(columns, [{ id: 4, board_id: 12 }]);
  assert.deepEqual(calls, [
    ['authorize', 7, 12, 'read'],
    ['find', 7, 12]
  ]);
});

test('board-scoped catalog mutations authorize write access', async (context) => {
  const calls = [];
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (...input) => {
    calls.push(['authorize', ...input]);
  });
  replaceMethod(context, catalogsRepository, 'createSubject', async (...input) => {
    calls.push(['create', ...input]);
    return { id: 8, board_id: 12 };
  });

  await catalogsService.createSubject(7, { name: 'Diseño', color: '#123456' }, 12);

  assert.deepEqual(calls, [
    ['authorize', 7, 12, 'write'],
    ['create', 7, { name: 'Diseño', color: '#123456' }, 12]
  ]);
});

test('a denied board mutation never reaches the repository', async (context) => {
  let repositoryCalled = false;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => {
    throw new ForbiddenError('Tu rol no permite realizar esta acción.');
  });
  replaceMethod(context, columnsRepository, 'deleteColumn', async () => {
    repositoryCalled = true;
    return true;
  });

  await assert.rejects(
    columnsService.deleteColumn(7, 20, 12),
    (error) => error.statusCode === 403
  );
  assert.equal(repositoryCalled, false);
});

test('board-scoped repositories filter by board id instead of legacy owner id', async (context) => {
  const queries = [];
  replaceMethod(context, pool, 'query', async (sql, parameters) => {
    queries.push({ sql: sql.replace(/\s+/g, ' ').trim(), parameters });
    return { rows: [], rowCount: 0 };
  });

  await columnsRepository.findAll(7, 12);
  await catalogsRepository.findAllSubjects(7, 12);
  await catalogsRepository.findAllPriorities(7, 12);

  assert.equal(queries.every((query) => query.sql.includes('board_id = $1')), true);
  assert.equal(queries.every((query) => query.parameters[0] === 12), true);
  assert.equal(queries.every((query) => !query.sql.includes('user_id = $1')), true);
});
