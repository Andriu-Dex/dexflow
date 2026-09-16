const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const columnsRepository = require('../src/repositories/columns.repository');
const catalogsRepository = require('../src/repositories/catalogs.repository');
const membersRepository = require('../src/repositories/members.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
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

function allowBoard(context) {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    owner_id: userId,
    role: 'owner',
    is_archived: false
  }));
  replaceMethod(context, columnsRepository, 'findById', async (userId, columnId, boardId) => ({
    id: columnId,
    board_id: boardId
  }));
}

test('task creation assigns multiple board members and records activity atomically', async (context) => {
  allowBoard(context);
  const { client, statements } = createTransaction(context);
  const members = [
    { user_id: 7, name: 'Ana' },
    { user_id: 9, name: 'Luis' }
  ];
  replaceMethod(context, membersRepository, 'findByIds', async () => members);
  let createInput;
  replaceMethod(context, tasksRepository, 'create', async (...input) => {
    createInput = input;
    return { id: 31, board_id: 12, name: input[1].name };
  });
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
  });

  const result = await tasksService.createTask(7, {
    name: 'Preparar informe',
    notes: '',
    column_id: 4,
    member_ids: [7, 9]
  }, 12);

  assert.equal(createInput[3], client);
  assert.deepEqual(result.members, members);
  assert.deepEqual(activities, [
    {
      boardId: 12,
      actorId: 7,
      action: 'card.created',
      metadata: { task_id: 31 }
    },
    {
      boardId: 12,
      actorId: 7,
      action: 'card.members_changed',
      metadata: {
        task_id: 31,
        previous_member_ids: [],
        new_member_ids: [7, 9]
      }
    }
  ]);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('task assignment rejects users outside the board before writing', async (context) => {
  allowBoard(context);
  replaceMethod(context, membersRepository, 'findByIds', async () => [{ user_id: 7 }]);
  let createCalled = false;
  replaceMethod(context, tasksRepository, 'create', async () => {
    createCalled = true;
  });

  await assert.rejects(
    tasksService.createTask(7, {
      name: 'Preparar informe',
      column_id: 4,
      member_ids: [7, 99]
    }, 12),
    (error) => error.statusCode === 400 && /miembros de este tablero/.test(error.message)
  );
  assert.equal(createCalled, false);
});

test('task assignment reports a membership removed during the transaction', async (context) => {
  allowBoard(context);
  const { statements } = createTransaction(context);
  replaceMethod(context, membersRepository, 'findByIds', async () => [{ user_id: 9 }]);
  replaceMethod(context, tasksRepository, 'create', async () => {
    const error = new Error('Foreign key violation');
    error.code = '23503';
    error.constraint = 'fk_card_members_board_user';
    throw error;
  });

  await assert.rejects(
    tasksService.createTask(7, {
      name: 'Preparar informe',
      column_id: 4,
      member_ids: [9]
    }, 12),
    (error) => error.statusCode === 400 && /ya no pertenece/.test(error.message)
  );
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('task update records only real assignment changes', async (context) => {
  allowBoard(context);
  const { client, statements } = createTransaction(context);
  const members = [{ user_id: 9, name: 'Luis' }];
  replaceMethod(context, membersRepository, 'findByIds', async () => members);
  replaceMethod(context, tasksRepository, 'findByIdForUpdate', async () => ({ id: 31 }));
  replaceMethod(context, tasksRepository, 'findMemberIds', async () => [7]);
  let updateClient;
  replaceMethod(context, tasksRepository, 'update', async (...input) => {
    updateClient = input[4];
    return { id: 31, board_id: 12, name: input[2].name };
  });
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
  });

  const result = await tasksService.updateTask(7, 31, {
    name: 'Preparar informe',
    notes: '',
    column_id: 4,
    member_ids: [9]
  }, 12);

  assert.equal(updateClient, client);
  assert.deepEqual(result.members, members);
  assert.deepEqual(activities[0].metadata, {
    task_id: 31,
    previous_member_ids: [7],
    new_member_ids: [9]
  });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('task detail updates record changed field names without storing content', async (context) => {
  allowBoard(context);
  const { statements } = createTransaction(context);
  replaceMethod(context, tasksRepository, 'findByIdForUpdate', async () => ({
    id: 31,
    name: 'Preparar informe',
    description: 'Texto anterior',
    column_id: 4,
    subject_id: null,
    priority_id: null,
    start_at: null,
    due_at: null,
    timezone: null,
    reminder_minutes_before: null,
    completed_at: null
  }));
  replaceMethod(context, tasksRepository, 'update', async () => ({
    id: 31,
    board_id: 12,
    name: 'Preparar informe',
    description: 'Texto nuevo',
    completed_at: '2026-09-16T12:00:00.000Z'
  }));
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => {
    activities.push(activity);
  });

  await tasksService.updateTask(7, 31, {
    name: 'Preparar informe',
    description: 'Texto nuevo',
    column_id: 4,
    start_at: null,
    due_at: '2026-09-20T17:00:00.000Z',
    timezone: 'America/Guayaquil',
    reminder_minutes_before: 60,
    is_completed: true
  }, 12);

  assert.equal(activities.length, 1);
  assert.equal(activities[0].action, 'card.completed');
  assert.deepEqual(activities[0].metadata.changed_fields, [
    'description',
    'due_at',
    'timezone',
    'reminder_minutes_before',
    'is_completed'
  ]);
  assert.equal(JSON.stringify(activities[0]).includes('Texto nuevo'), false);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('card labels are validated by board and activity stores only label ids', async (context) => {
  allowBoard(context);
  const { statements } = createTransaction(context);
  const labels = [
    { id: 5, board_id: 12, name: 'Urgente', color: '#e2445c' },
    { id: 8, board_id: 12, name: 'Cliente', color: '#0073ea' }
  ];
  replaceMethod(context, catalogsRepository, 'findLabelsByIds', async () => labels);
  replaceMethod(context, tasksRepository, 'create', async () => ({ id: 41, board_id: 12 }));
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => activities.push(activity));

  const created = await tasksService.createTask(7, {
    name: 'Tarjeta etiquetada',
    column_id: 4,
    label_ids: [5, 8]
  }, 12);

  assert.deepEqual(created.labels, labels);
  assert.equal(activities[1].action, 'card.labels_changed');
  assert.deepEqual(activities[1].metadata, {
    task_id: 41,
    previous_label_ids: [],
    new_label_ids: [5, 8]
  });
  assert.equal(JSON.stringify(activities[1]).includes('Urgente'), false);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('card labels reject ids outside the board before writing', async (context) => {
  allowBoard(context);
  replaceMethod(context, catalogsRepository, 'findLabelsByIds', async () => [{ id: 5 }]);
  let createCalled = false;
  replaceMethod(context, tasksRepository, 'create', async () => {
    createCalled = true;
  });

  await assert.rejects(
    tasksService.createTask(7, {
      name: 'Tarjeta etiquetada',
      column_id: 4,
      label_ids: [5, 99]
    }, 12),
    (error) => error.statusCode === 400 && /etiquetas de este tablero/.test(error.message)
  );
  assert.equal(createCalled, false);
});

test('card archive and restore are transactional and auditable', async (context) => {
  allowBoard(context);
  const { client, statements } = createTransaction(context);
  replaceMethod(context, tasksRepository, 'softDelete', async (...input) => {
    assert.equal(input[3], client);
    return true;
  });
  replaceMethod(context, tasksRepository, 'restore', async (...input) => {
    assert.equal(input[3], client);
    return { id: 31, name: 'Tarjeta restaurada' };
  });
  const activities = [];
  replaceMethod(context, activitiesRepository, 'create', async (activity) => activities.push(activity));

  await tasksService.softDeleteTask(7, 31, 12);
  const restored = await tasksService.restoreTask(7, 31, 12);

  assert.equal(restored.id, 31);
  assert.deepEqual(activities.map((activity) => activity.action), ['card.archived', 'card.restored']);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE', 'BEGIN', 'COMMIT', 'RELEASE']);
});

test('archived card listing is authorized and bounded', async (context) => {
  allowBoard(context);
  let repositoryInput;
  replaceMethod(context, tasksRepository, 'findArchived', async (...input) => {
    repositoryInput = input;
    return { items: [], pagination: { limit: 25, offset: 0, total: 0, has_more: false } };
  });

  const result = await tasksService.getArchivedTasks(7, 12, 25, 0);
  assert.deepEqual(repositoryInput, [7, 12, 25, 0]);
  assert.equal(result.pagination.has_more, false);
});
