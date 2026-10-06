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

  assert.deepEqual(repositoryInput, [7, 3, 4, 'all']);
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

test('board administration authorizes before updating repository state', async (context) => {
  const calls = [];
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => {
    calls.push(['access', userId, boardId]);
    return { id: boardId, role: 'admin', is_archived: false };
  });
  replaceMethod(context, boardsRepository, 'update', async (...input) => {
    calls.push(['update', ...input]);
    return { id: input[0], ...input[1] };
  });

  const input = { name: 'Renombrado', description: '', visibility: 'private' };
  const board = await boardsService.updateBoard(7, 12, input);

  assert.equal(board.name, 'Renombrado');
  assert.deepEqual(calls, [
    ['access', 7, 12],
    ['update', 12, input]
  ]);
});

test('board restoration uses the archived-board restore policy', async (context) => {
  const calls = [];
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => {
    calls.push(['access', userId, boardId]);
    return { id: boardId, role: 'admin', is_archived: true };
  });
  replaceMethod(context, boardsRepository, 'setArchived', async (...input) => {
    calls.push(['archive', ...input]);
    return { id: input[0], is_archived: input[1] };
  });

  await boardsService.restoreBoard(7, 12);

  assert.deepEqual(calls, [
    ['access', 7, 12],
    ['archive', 12, false]
  ]);
});

test('regular members cannot administer a board', async (context) => {
  let updateCalled = false;
  replaceMethod(context, boardsRepository, 'findAccess', async () => ({
    id: 12,
    role: 'member',
    is_archived: false
  }));
  replaceMethod(context, boardsRepository, 'update', async () => {
    updateCalled = true;
  });

  await assert.rejects(
    boardsService.updateBoard(7, 12, {
      name: 'No permitido',
      description: '',
      visibility: 'private'
    }),
    (error) => error.statusCode === 403
  );
  assert.equal(updateCalled, false);
});

test('only owners can permanently delete a board, including archived boards', async (context) => {
  replaceMethod(context, boardsRepository, 'findAccess', async () => ({ id: 12, role: 'owner', is_archived: true }));
  replaceMethod(context, boardsRepository, 'removeOwnedBoard', async (...input) => {
    assert.deepEqual(input, [7, 12, 'Exact name']);
    return true;
  });
  await boardsService.deleteBoard(7, 12, 'Exact name');
});
