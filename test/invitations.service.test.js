const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const invitationsRepository = require('../src/repositories/invitations.repository');
const usersRepository = require('../src/repositories/users.repository');
const emailAdapter = require('../src/integrations/email.adapter');
const logger = require('../src/utils/logger');
const invitationsService = require('../src/services/invitations.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function allowAdministration(context) {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    name: 'Lanzamiento',
    role: 'admin',
    is_archived: false,
    user_id: userId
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

test('board invitation hashes its token and sends only the raw one by email', async (context) => {
  allowAdministration(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, invitationsRepository, 'expirePending', async () => {});
  replaceMethod(context, invitationsRepository, 'findMemberByEmail', async () => null);
  replaceMethod(context, invitationsRepository, 'findPending', async () => null);
  replaceMethod(context, usersRepository, 'findById', async () => ({ id: 7, name: 'Ana' }));

  let stored;
  replaceMethod(context, invitationsRepository, 'create', async (input) => {
    stored = input;
    return {
      id: 31,
      board_id: input.boardId,
      email: input.email,
      invited_by: input.invitedBy,
      role: input.role,
      expires_at: input.expiresAt
    };
  });
  let delivered;
  replaceMethod(context, emailAdapter, 'sendBoardInvitationEmail', async (input) => {
    delivered = input;
  });

  const result = await invitationsService.createInvitation(7, 12, {
    email: 'invitada@example.com',
    role: 'member',
    delivery_method: 'email',
    expires_in_days: 7
  });

  assert.match(result.message, /invitación/);
  assert.match(stored.tokenHash, /^[a-f0-9]{64}$/);
  assert.match(delivered.token, /^[a-f0-9]{64}$/);
  assert.notEqual(stored.tokenHash, delivered.token);
  assert.equal(stored.email, 'invitada@example.com');
  assert.equal(stored.deliveryMethod, 'email');
  assert.equal(delivered.boardName, 'Lanzamiento');
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    invitationId: 31,
    action: 'invitation.created',
    metadata: { delivery_method: 'email', role: 'member' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('inviting an existing member returns the same generic response without sending email', async (context) => {
  allowAdministration(context);
  replaceMethod(context, invitationsRepository, 'expirePending', async () => {});
  replaceMethod(context, invitationsRepository, 'findMemberByEmail', async () => ({
    user_id: 22,
    role: 'member'
  }));
  let emailSent = false;
  replaceMethod(context, emailAdapter, 'sendBoardInvitationEmail', async () => {
    emailSent = true;
  });

  const result = await invitationsService.createInvitation(7, 12, {
    email: 'miembro@example.com',
    role: 'viewer',
    delivery_method: 'email',
    expires_in_days: 7
  });

  assert.match(result.message, /Si el correo/);
  assert.equal(emailSent, false);
});

test('members cannot list board invitations', async (context) => {
  replaceMethod(context, boardsRepository, 'findAccess', async () => ({
    id: 12,
    role: 'member',
    is_archived: false
  }));
  let listCalled = false;
  replaceMethod(context, invitationsRepository, 'list', async () => {
    listCalled = true;
    return [];
  });

  await assert.rejects(
    invitationsService.listInvitations(7, 12, { limit: 25, offset: 0 }),
    (error) => error.statusCode === 403
  );
  assert.equal(listCalled, false);
});

test('an SMTP failure invalidates the invitation and returns an operational error', async (context) => {
  allowAdministration(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, invitationsRepository, 'expirePending', async () => {});
  replaceMethod(context, invitationsRepository, 'findMemberByEmail', async () => null);
  replaceMethod(context, invitationsRepository, 'findPending', async () => null);
  replaceMethod(context, usersRepository, 'findById', async () => ({ id: 7, name: 'Ana' }));
  replaceMethod(context, invitationsRepository, 'create', async (input) => ({
    id: 31,
    board_id: input.boardId,
    email: input.email,
    invited_by: input.invitedBy,
    role: input.role,
    expires_at: input.expiresAt
  }));
  let cancelled;
  replaceMethod(context, invitationsRepository, 'cancel', async (...input) => {
    cancelled = input;
    return { id: 31, board_id: 12, status: 'cancelled' };
  });
  replaceMethod(context, emailAdapter, 'sendBoardInvitationEmail', async () => {
    throw new Error('SMTP unavailable');
  });
  replaceMethod(context, logger, 'error', () => {});

  await assert.rejects(
    invitationsService.createInvitation(7, 12, {
      email: 'invitada@example.com',
      role: 'member',
      delivery_method: 'email',
      expires_in_days: 7
    }),
    (error) => error.statusCode === 502 && error.code === 'EMAIL_DELIVERY_ERROR'
  );
  assert.deepEqual(cancelled.slice(0, 2), [12, 31]);
  assert.deepEqual(activities.map((activity) => activity.action), [
    'invitation.created',
    'invitation.cancelled'
  ]);
  assert.deepEqual(activities[1].metadata, { reason: 'delivery_failed' });
  assert.deepEqual(statements, [
    'BEGIN', 'COMMIT', 'RELEASE',
    'BEGIN', 'COMMIT', 'RELEASE'
  ]);
});

test('shareable link invitation returns the raw URL once without using SMTP', async (context) => {
  allowAdministration(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, invitationsRepository, 'expirePending', async () => {});
  replaceMethod(context, usersRepository, 'findById', async () => ({ id: 7, name: 'Ana' }));
  let stored;
  replaceMethod(context, invitationsRepository, 'create', async (input) => {
    stored = input;
    return {
      id: 44,
      board_id: input.boardId,
      email: null,
      delivery_method: input.deliveryMethod,
      role: input.role,
      status: 'pending',
      invited_by: input.invitedBy,
      expires_at: input.expiresAt
    };
  });
  let emailSent = false;
  replaceMethod(context, emailAdapter, 'sendBoardInvitationEmail', async () => {
    emailSent = true;
  });

  const result = await invitationsService.createInvitation(7, 12, {
    role: 'viewer',
    delivery_method: 'link',
    expires_in_days: 1
  });

  assert.equal(stored.email, undefined);
  assert.equal(stored.deliveryMethod, 'link');
  assert.match(stored.tokenHash, /^[a-f0-9]{64}$/);
  assert.match(result.invitation_url, /login\.html\?invitation=[a-f0-9]{64}$/);
  assert.equal(result.invitation.delivery_method, 'link');
  assert.equal(emailSent, false);
  assert.ok(stored.expiresAt.getTime() <= Date.now() + (24 * 60 * 60 * 1000) + 1000);
  assert.equal(activities[0].action, 'invitation.created');
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('regenerating a shareable link rotates its token and chosen expiration', async (context) => {
  allowAdministration(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, invitationsRepository, 'expirePending', async () => {});
  replaceMethod(context, invitationsRepository, 'findForBoard', async () => ({
    id: 44,
    board_id: 12,
    delivery_method: 'link',
    role: 'member',
    status: 'pending'
  }));
  replaceMethod(context, usersRepository, 'findById', async () => ({ id: 7, name: 'Ana' }));
  let rotation;
  replaceMethod(context, invitationsRepository, 'rotate', async (...input) => {
    rotation = input;
    return {
      id: input[0],
      board_id: 12,
      delivery_method: 'link',
      role: 'member',
      status: 'pending',
      expires_at: input[2]
    };
  });

  const result = await invitationsService.resendInvitation(7, 12, 44, {
    expires_in_days: 30
  });

  assert.match(rotation[1], /^[a-f0-9]{64}$/);
  assert.ok(rotation[2].getTime() > Date.now() + (29 * 24 * 60 * 60 * 1000));
  assert.match(result.invitation_url, /invitation=[a-f0-9]{64}$/);
  assert.equal(result.message, 'Enlace de invitación generado. Cópialo antes de cerrar esta ventana.');
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    invitationId: 44,
    action: 'invitation.regenerated',
    metadata: { delivery_method: 'link', role: 'member' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('cancelling an invitation records the activity in the same transaction', async (context) => {
  allowAdministration(context);
  const statements = createTransaction(context);
  const activities = captureActivities(context);
  replaceMethod(context, invitationsRepository, 'findForBoard', async () => ({
    id: 44,
    board_id: 12,
    status: 'pending'
  }));
  replaceMethod(context, invitationsRepository, 'cancel', async () => ({
    id: 44,
    board_id: 12,
    status: 'cancelled'
  }));

  const result = await invitationsService.cancelInvitation(7, 12, 44);

  assert.equal(result.status, 'cancelled');
  assert.deepEqual(activities, [{
    boardId: 12,
    actorId: 7,
    invitationId: 44,
    action: 'invitation.cancelled',
    metadata: { reason: 'user_request' }
  }]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});
