const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const cardTransfersRepository = require('../src/repositories/card-transfers.repository');
const boardAccessService = require('../src/services/board-access.service');
const tasksService = require('../src/services/tasks.service');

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
  return { client, statements };
}

test('card copy requires source read and destination write access', async (context) => {
  const authorizations = [];
  replaceMethod(context, boardAccessService, 'authorizeBoard', async (...input) => {
    authorizations.push(input);
    return { role: 'member', is_archived: false };
  });
  const { client, statements } = createTransaction(context);
  let copyInput;
  replaceMethod(context, cardTransfersRepository, 'copyCard', async (...input) => {
    copyInput = input;
    return { id: 44, board_id: 20, name: 'Copia' };
  });
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
  });

  const result = await tasksService.copyTask(7, 31, {
    destination_board_id: 20,
    destination_column_id: 8,
    name: 'Copia'
  }, 12);

  assert.deepEqual(authorizations, [
    [7, 12, boardAccessService.BOARD_OPERATIONS.READ],
    [7, 20, boardAccessService.BOARD_OPERATIONS.WRITE]
  ]);
  assert.equal(copyInput[0].appendCopySuffix, true);
  assert.equal(copyInput[1], client);
  assert.deepEqual(result, {
    task: { id: 44, board_id: 20, name: 'Copia' },
    destination_board_id: 20,
    source_archived: false,
    copied_discussion: false
  });
  assert.deepEqual(activities[0], {
    boardId: 20,
    actorId: 7,
    taskId: 44,
    action: 'card.copied',
    metadata: { task_id: 44 }
  });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('moving inside a board preserves the card and records its destination list', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({
    role: 'member',
    is_archived: false
  }));
  const { client, statements } = createTransaction(context);
  replaceMethod(context, cardTransfersRepository, 'moveWithinBoard', async (...input) => {
    assert.deepEqual(input, [7, 12, 31, 9, client]);
    return { id: 31, board_id: 12, column_id: 9 };
  });
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input) => {
    activity = input;
  });

  const result = await tasksService.moveTask(7, 31, {
    destination_board_id: 12,
    destination_column_id: 9
  }, 12);

  assert.equal(result.task.id, 31);
  assert.equal(result.copied_discussion, true);
  assert.deepEqual(activity, {
    boardId: 12,
    actorId: 7,
    taskId: 31,
    action: 'card.moved',
    metadata: { task_id: 31, destination_column_id: 9 }
  });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('moving across boards archives the source and keeps board ids out of activity metadata', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({
    role: 'member',
    is_archived: false
  }));
  const { statements } = createTransaction(context);
  replaceMethod(context, cardTransfersRepository, 'copyCard', async () => ({
    id: 52,
    board_id: 20,
    name: 'Tarjeta movida'
  }));
  replaceMethod(context, cardTransfersRepository, 'archiveSource', async () => true);
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
  });

  const result = await tasksService.moveTask(7, 31, {
    destination_board_id: 20,
    destination_column_id: 8
  }, 12);

  assert.equal(result.source_archived, true);
  assert.equal(result.copied_discussion, false);
  assert.deepEqual(activities.map((activity) => activity.action), [
    'card.moved_out',
    'card.moved_in'
  ]);
  assert.equal(JSON.stringify(activities.map((activity) => activity.metadata)).includes('20'), false);
  assert.equal(JSON.stringify(activities.map((activity) => activity.metadata)).includes('12'), false);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});
