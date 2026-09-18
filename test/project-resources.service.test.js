const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const boardsRepository = require('../src/repositories/boards.repository');
const resourcesRepository = require('../src/repositories/project-resources.repository');
const resourcesService = require('../src/services/project-resources.service');

function replace(context, object, method, value) {
  const original = object[method]; object[method] = value;
  context.after(() => { object[method] = original; });
}
function allow(context, role) {
  replace(context, boardsRepository, 'findAccess', async () => ({ id: 12, role, is_archived: false }));
}
function transaction(context) {
  const client = { query: async () => ({ rows: [] }), release() {} };
  replace(context, pool, 'connect', async () => client);
  return client;
}

test('viewers read resources but cannot manage them', async (context) => {
  allow(context, 'viewer');
  replace(context, resourcesRepository, 'listResources', async () => [{ id: 4 }]);
  const result = await resourcesService.listResources(2, 12);
  assert.equal(result.can_manage, false);
  await assert.rejects(
    resourcesService.createResource(2, 12, { name: 'X' }),
    (error) => error.statusCode === 403
  );
});

test('members assign only resources from the same board', async (context) => {
  allow(context, 'member');
  const client = transaction(context);
  replace(context, resourcesRepository, 'findTask', async () => ({ id: 8, deleted_at: null }));
  replace(context, resourcesRepository, 'findResourceIds', async () => [4]);
  let assignment;
  replace(context, resourcesRepository, 'replaceCardResources', async (...args) => { assignment = args; });
  replace(context, resourcesRepository, 'listCardResources', async () => [{ id: 4 }]);
  replace(context, resourcesRepository, 'listResources', async () => [{ id: 4 }]);
  const activities = require('../src/repositories/activities.repository');
  replace(context, activities, 'create', async () => {});

  const result = await resourcesService.updateCardResources(2, 12, 8, [4]);
  assert.deepEqual(assignment, [12, 8, [4], 2, client]);
  assert.equal(result.selected.length, 1);

  replace(context, resourcesRepository, 'findResourceIds', async () => []);
  await assert.rejects(resourcesService.updateCardResources(2, 12, 8, [9]), /no pertenece/);
});
