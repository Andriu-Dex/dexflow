const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const dependenciesRepository = require('../src/repositories/card-dependencies.repository');
const dependenciesService = require('../src/services/card-dependencies.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => { object[method] = original; });
}

function allowBoard(context, role = 'owner') {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    owner_id: role === 'owner' ? userId : 1,
    role,
    is_archived: false
  }));
}

function createTransaction(context) {
  const statements = [];
  const client = {
    async query(statement) {
      statements.push(statement);
      return { rows: [], rowCount: 0 };
    },
    release() { statements.push('RELEASE'); }
  };
  replaceMethod(context, pool, 'connect', async () => client);
  return { client, statements };
}

test('viewers can read dependencies without edit access', async (context) => {
  allowBoard(context, 'viewer');
  replaceMethod(context, dependenciesRepository, 'findTask', async () => ({ id: 8, deleted_at: null }));
  replaceMethod(context, dependenciesRepository, 'listDependencies', async () => ({
    predecessors: [{ predecessor_task_id: 7 }],
    successors: []
  }));

  const result = await dependenciesService.listDependencies(3, 12, 8);

  assert.equal(result.can_edit, false);
  assert.equal(result.predecessors[0].predecessor_task_id, 7);
});

test('members replace valid dependencies transactionally and record only ids', async (context) => {
  allowBoard(context, 'member');
  const { client, statements } = createTransaction(context);
  replaceMethod(context, dependenciesRepository, 'findTask', async () => ({ id: 8, deleted_at: null }));
  replaceMethod(context, dependenciesRepository, 'findActiveTaskIds', async () => [6, 7]);
  replaceMethod(context, dependenciesRepository, 'findCycleTargets', async () => []);
  let replacement;
  replaceMethod(context, dependenciesRepository, 'replacePredecessors', async (...args) => {
    replacement = args;
  });
  replaceMethod(context, dependenciesRepository, 'listDependencies', async () => ({
    predecessors: [], successors: []
  }));
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input) => { activity = input; });
  const input = [
    { predecessor_task_id: 6, dependency_type: 'finish_to_start' },
    { predecessor_task_id: 7, dependency_type: 'finish_to_start' }
  ];

  const result = await dependenciesService.updateDependencies(3, 12, 8, input);

  assert.equal(result.can_edit, true);
  assert.deepEqual(replacement, [12, 8, input, 3, client]);
  assert.deepEqual(activity.metadata, { predecessor_task_ids: [6, 7] });
  assert.deepEqual(statements, ['BEGIN', 'SELECT id FROM boards WHERE id = $1 FOR UPDATE', 'COMMIT', 'RELEASE']);
});

test('dependency updates reject self references, foreign cards and cycles', async (context) => {
  allowBoard(context, 'member');
  await assert.rejects(
    dependenciesService.updateDependencies(3, 12, 8, [
      { predecessor_task_id: 8, dependency_type: 'finish_to_start' }
    ]),
    /sí misma/
  );

  createTransaction(context);
  replaceMethod(context, dependenciesRepository, 'findTask', async () => ({ id: 8, deleted_at: null }));
  replaceMethod(context, dependenciesRepository, 'findActiveTaskIds', async () => []);
  await assert.rejects(
    dependenciesService.updateDependencies(3, 12, 8, [
      { predecessor_task_id: 7, dependency_type: 'finish_to_start' }
    ]),
    /no pertenece al tablero/
  );

  replaceMethod(context, dependenciesRepository, 'findActiveTaskIds', async () => [7]);
  replaceMethod(context, dependenciesRepository, 'findCycleTargets', async () => [7]);
  await assert.rejects(
    dependenciesService.updateDependencies(3, 12, 8, [
      { predecessor_task_id: 7, dependency_type: 'finish_to_start' }
    ]),
    /ciclo/
  );
});

test('viewers cannot update dependencies', async (context) => {
  allowBoard(context, 'viewer');
  await assert.rejects(
    dependenciesService.updateDependencies(3, 12, 8, []),
    (error) => error.statusCode === 403
  );
});
