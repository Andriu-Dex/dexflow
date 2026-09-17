const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const boardAccessService = require('../src/services/board-access.service');
const checklistsRepository = require('../src/repositories/checklists.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const checklistsService = require('../src/services/checklists.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

test('listChecklists authorizes reads and returns ordered repository data', async (context) => {
  const expected = [{ id: 10, title: 'Entrega', items: [] }];
  let operation;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (_userId, _boardId, requested) => {
    operation = requested;
  });
  replaceMethod(context, tasksRepository, 'findById', async () => ({ id: 8 }));
  replaceMethod(context, checklistsRepository, 'list', async () => expected);

  assert.deepEqual(await checklistsService.listChecklists(1, 2, 8), expected);
  assert.equal(operation, boardAccessService.BOARD_OPERATIONS.READ);
});

test('listChecklists does not reveal a task outside the board', async (context) => {
  let listCalled = false;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, tasksRepository, 'findById', async () => null);
  replaceMethod(context, checklistsRepository, 'list', async () => {
    listCalled = true;
  });

  await assert.rejects(
    checklistsService.listChecklists(1, 2, 999),
    (error) => error.statusCode === 404
  );
  assert.equal(listCalled, false);
});
