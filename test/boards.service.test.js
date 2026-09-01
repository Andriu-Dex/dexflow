const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const boardsRepository = require('../src/repositories/boards.repository');
const boardsService = require('../src/services/boards.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

test('board listing returns bounded pagination metadata', async (context) => {
  let repositoryInput;
  replaceMethod(context, boardsRepository, 'findAllForUser', async (...input) => {
    repositoryInput = input;
    return [{ id: 1 }, { id: 2 }, { id: 3 }];
  });

  const result = await boardsService.listBoards(7, { limit: 2, offset: 4 });

  assert.deepEqual(repositoryInput, [7, 3, 4]);
  assert.deepEqual(result, {
    items: [{ id: 1 }, { id: 2 }],
    pagination: { limit: 2, offset: 4, has_more: true }
  });
});

test('board creation hides workspaces where the user cannot create boards', async (context) => {
  replaceMethod(context, boardsRepository, 'create', async () => null);

  await assert.rejects(
    boardsService.createBoard(7, {
      workspace_id: 90,
      name: 'Proyecto privado',
      visibility: 'private'
    }),
    (error) => error.statusCode === 404
  );
});

test('board creation returns the owner-scoped board', async (context) => {
  replaceMethod(context, boardsRepository, 'create', async (userId, input) => ({
    id: 20,
    owner_id: userId,
    workspace_id: input.workspace_id,
    name: input.name,
    role: 'owner'
  }));

  const board = await boardsService.createBoard(7, {
    workspace_id: 3,
    name: 'Proyecto nuevo',
    visibility: 'private'
  });

  assert.deepEqual(board, {
    id: 20,
    owner_id: 7,
    workspace_id: 3,
    name: 'Proyecto nuevo',
    role: 'owner'
  });
});
