const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const locationsRepository = require('../src/repositories/locations.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const geocodingAdapter = require('../src/integrations/geocoding.adapter');
const boardAccessService = require('../src/services/board-access.service');
const locationsService = require('../src/services/locations.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function mockTransaction(context) {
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

test('location searches hide cards outside the authorized board', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, tasksRepository, 'findById', async () => null);
  let providerCalled = false;
  replaceMethod(context, geocodingAdapter, 'isConfigured', () => true);
  replaceMethod(context, geocodingAdapter, 'searchAddresses', async () => {
    providerCalled = true;
    return [];
  });

  await assert.rejects(
    locationsService.searchLocations(7, 12, 99, 'Quito'),
    (error) => error.statusCode === 404
  );
  assert.equal(providerCalled, false);
});

test('location search degrades to text-only mode when geocoding is unavailable', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, tasksRepository, 'findById', async () => ({ id: 9, board_id: 12 }));
  replaceMethod(context, geocodingAdapter, 'isConfigured', () => false);

  assert.deepEqual(
    await locationsService.searchLocations(7, 12, 9, 'Centro histórico'),
    { items: [], provider_available: false }
  );
});

test('signed location selections are bound to user, board and card', () => {
  const location = {
    address_text: 'Plaza Grande, Quito, Ecuador',
    location_name: 'Plaza Grande',
    place_id: 'place-1',
    latitude: -0.220164,
    longitude: -78.512327
  };
  const token = locationsService.signSelection(location, { userId: 7, boardId: 12, taskId: 9 });

  assert.deepEqual(
    locationsService.verifySelection(token, { userId: 7, boardId: 12, taskId: 9 }).address_text,
    location.address_text
  );
  assert.throws(
    () => locationsService.verifySelection(token, { userId: 8, boardId: 12, taskId: 9 }),
    (error) => error.statusCode === 400
  );
  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  assert.throws(
    () => locationsService.verifySelection(tampered, { userId: 7, boardId: 12, taskId: 9 }),
    (error) => error.statusCode === 400
  );
});

test('text-only locations store no coordinates or private activity metadata', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  const statements = mockTransaction(context);
  let storedLocation;
  replaceMethod(context, locationsRepository, 'updateTaskLocation', async (boardId, taskId, location) => {
    storedLocation = { boardId, taskId, ...location };
    return { id: taskId, ...location, location_updated_at: new Date() };
  });
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (entry) => {
    activity = entry;
  });

  const result = await locationsService.updateLocation(7, 12, 9, {
    address_text: 'Frente al parque del barrio'
  });

  assert.deepEqual(storedLocation, {
    boardId: 12,
    taskId: 9,
    address_text: 'Frente al parque del barrio',
    location_name: null,
    place_id: null,
    latitude: null,
    longitude: null
  });
  assert.equal(result.latitude, null);
  assert.deepEqual(activity.metadata, { task_id: 9, has_coordinates: false });
  assert.equal(JSON.stringify(activity).includes('parque'), false);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('location writes authorize the role before opening a transaction', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => {
    const error = new Error('Forbidden');
    error.statusCode = 403;
    throw error;
  });
  let transactionOpened = false;
  replaceMethod(context, pool, 'connect', async () => {
    transactionOpened = true;
  });

  await assert.rejects(
    locationsService.updateLocation(7, 12, 9, { address_text: null }),
    (error) => error.statusCode === 403
  );
  assert.equal(transactionOpened, false);
});
