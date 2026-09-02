const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const boardsRepository = require('../src/repositories/boards.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('../src/services/board-access.service');

const permissionMatrix = {
  owner: ['read', 'write', 'administer', 'restore', 'delete'],
  admin: ['read', 'write', 'administer', 'restore'],
  member: ['read', 'write'],
  viewer: ['read']
};

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

for (const [role, allowedOperations] of Object.entries(permissionMatrix)) {
  for (const operation of Object.values(BOARD_OPERATIONS)) {
    test(`${role} ${allowedOperations.includes(operation) ? 'can' : 'cannot'} ${operation} a board`, async (context) => {
      replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
        id: boardId,
        role,
        is_archived: false,
        requested_by: userId
      }));

      if (allowedOperations.includes(operation)) {
        const board = await authorizeBoard(7, 12, operation);
        assert.equal(board.id, 12);
      } else {
        await assert.rejects(
          authorizeBoard(7, 12, operation),
          (error) => error.statusCode === 403
        );
      }
    });
  }
}

test('board authorization hides boards outside the user scope', async (context) => {
  replaceMethod(context, boardsRepository, 'findAccess', async () => null);

  await assert.rejects(
    authorizeBoard(7, 99, BOARD_OPERATIONS.READ),
    (error) => error.statusCode === 404
  );
});

test('archived boards remain readable but reject mutations', async (context) => {
  replaceMethod(context, boardsRepository, 'findAccess', async () => ({
    id: 12,
    role: 'owner',
    is_archived: true
  }));

  assert.equal((await authorizeBoard(7, 12, BOARD_OPERATIONS.READ)).id, 12);
  assert.equal((await authorizeBoard(7, 12, BOARD_OPERATIONS.RESTORE)).id, 12);
  await assert.rejects(
    authorizeBoard(7, 12, BOARD_OPERATIONS.WRITE),
    (error) => error.statusCode === 409
  );
});
