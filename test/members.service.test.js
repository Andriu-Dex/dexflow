const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const checklistsRepository = require('../src/repositories/checklists.repository');
const membersRepository = require('../src/repositories/members.repository');
const membersService = require('../src/services/members.service');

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

function captureActivities(context) {
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
    return { id: activities.length, ...activity };
  });
  return activities;
}

function allowBoard(context, actorRole = 'owner') {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    owner_id: actorRole === 'owner' ? userId : 1,
    role: actorRole,
    is_archived: false
  }));
}

function lockContext(context, { actorRole = 'owner', targetRole = 'member' } = {}) {
  replaceMethod(context, membersRepository, 'findBoardForUpdate', async () => ({
    id: 12,
    owner_id: 7,
    is_archived: false
  }));
  replaceMethod(context, membersRepository, 'findUsersForUpdate', async (boardId, userIds) => (
    userIds.map((userId) => ({
      board_id: boardId,
      user_id: userId,
      role: userId === 7 ? actorRole : targetRole,
      name: userId === 7 ? 'Ana' : 'Luis',
      email: userId === 7 ? 'ana@example.com' : 'luis@example.com'
    }))
  ));
}

test('member listing is available to viewers and includes bounded pagination', async (context) => {
  allowBoard(context, 'viewer');
  let repositoryInput;
  replaceMethod(context, membersRepository, 'list', async (...input) => {
    repositoryInput = input;
    return [{ user_id: 1 }, { user_id: 2 }, { user_id: 3 }];
  });

  const result = await membersService.listMembers(7, 12, { limit: 2, offset: 4 });

  assert.deepEqual(repositoryInput, [12, 7, 3, 4]);
  assert.deepEqual(result, {
    items: [{ user_id: 1 }, { user_id: 2 }],
    pagination: { limit: 2, offset: 4, has_more: true }
  });
});

test('owner can promote a member to administrator transactionally', async (context) => {
  allowBoard(context);
  lockContext(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  let updateInput;
  replaceMethod(context, membersRepository, 'updateRole', async (...input) => {
    updateInput = input.slice(0, 3);
    return { board_id: input[0], user_id: input[1], role: input[2] };
  });

  const member = await membersService.updateMemberRole(7, 12, 9, 'admin');

  assert.deepEqual(updateInput, [12, 9, 'admin']);
  assert.equal(member.role, 'admin');
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    targetUserId: 9,
    action: 'member.role_changed',
    metadata: { previous_role: 'member', new_role: 'admin' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('administrator cannot promote a member to administrator', async (context) => {
  allowBoard(context, 'admin');
  lockContext(context, { actorRole: 'admin', targetRole: 'member' });
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  let updateCalled = false;
  replaceMethod(context, membersRepository, 'updateRole', async () => {
    updateCalled = true;
  });

  await assert.rejects(
    membersService.updateMemberRole(7, 12, 9, 'admin'),
    (error) => error.statusCode === 403
  );
  assert.equal(updateCalled, false);
  assert.deepEqual(activities, []);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('member role update rolls back when its activity cannot be stored', async (context) => {
  allowBoard(context);
  lockContext(context);
  const statements = createTransaction(context);
  let updateCalled = false;
  replaceMethod(context, membersRepository, 'updateRole', async (...input) => {
    updateCalled = true;
    return { board_id: input[0], user_id: input[1], role: input[2] };
  });
  replaceMethod(context, activitiesRepository, 'create', async () => {
    throw new Error('Activity storage unavailable');
  });

  await assert.rejects(
    membersService.updateMemberRole(7, 12, 9, 'admin'),
    /Activity storage unavailable/
  );

  assert.equal(updateCalled, true);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('non-owner can leave while the owner must transfer ownership first', async (context) => {
  allowBoard(context, 'member');
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, membersRepository, 'findBoardForUpdate', async () => ({
    id: 12,
    owner_id: 1,
    is_archived: false
  }));
  replaceMethod(context, membersRepository, 'findByUser', async () => ({
    board_id: 12,
    user_id: 7,
    role: 'member'
  }));
  let removed;
  let clearedAssignments;
  replaceMethod(context, checklistsRepository, 'clearMemberAssignments', async (...input) => {
    clearedAssignments = input.slice(0, 2);
  });
  replaceMethod(context, membersRepository, 'remove', async (...input) => {
    removed = input.slice(0, 2);
  });

  const result = await membersService.leaveBoard(7, 12);
  assert.deepEqual(removed, [12, 7]);
  assert.deepEqual(clearedAssignments, [12, 7]);
  assert.match(result.message, /Abandonaste/);
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    targetUserId: 7,
    action: 'member.left',
    metadata: { previous_role: 'member' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('owner cannot leave without transferring ownership', async (context) => {
  allowBoard(context, 'owner');
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, membersRepository, 'findBoardForUpdate', async () => ({
    id: 12,
    owner_id: 7,
    is_archived: false
  }));
  replaceMethod(context, membersRepository, 'findByUser', async () => ({
    board_id: 12,
    user_id: 7,
    role: 'owner'
  }));

  await assert.rejects(
    membersService.leaveBoard(7, 12),
    (error) => error.statusCode === 409
  );
  assert.deepEqual(activities, []);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('ownership transfer updates both roles and board owner in one transaction', async (context) => {
  allowBoard(context);
  lockContext(context, { actorRole: 'owner', targetRole: 'viewer' });
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  const roleUpdates = [];
  replaceMethod(context, membersRepository, 'updateRole', async (...input) => {
    roleUpdates.push(input.slice(0, 3));
  });
  let ownerUpdate;
  replaceMethod(context, membersRepository, 'updateOwner', async (...input) => {
    ownerUpdate = input.slice(0, 2);
  });

  const result = await membersService.transferOwnership(7, 12, 9);

  assert.deepEqual(roleUpdates, [
    [12, 7, 'admin'],
    [12, 9, 'owner']
  ]);
  assert.deepEqual(ownerUpdate, [12, 9]);
  assert.equal(result.owner_id, 9);
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    targetUserId: 9,
    action: 'board.ownership_transferred',
    metadata: { previous_owner_role: 'admin', new_owner_role: 'owner' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});
