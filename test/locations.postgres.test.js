const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('locations enforce board roles, preserve verified coordinates and support removal', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const locationsService = require('../src/services/locations.service');
  const tasksService = require('../src/services/tasks.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.end();
    await applicationPool.end();
  });

  const ownerResult = await pool.query(`
    SELECT user_account.id, board.workspace_id
    FROM users AS user_account
    JOIN boards AS board
      ON board.owner_id = user_account.id AND board.is_personal = TRUE
    WHERE user_account.email = 'legacy-migration@example.test'
  `);
  const owner = ownerResult.rows[0];
  const usersResult = await pool.query(`
    INSERT INTO users (email, name, password_hash)
    VALUES
      ('location-member@example.test', 'Miembro ubicación', 'test-hash'),
      ('location-viewer@example.test', 'Observador ubicación', 'test-hash'),
      ('location-outsider@example.test', 'Persona externa ubicación', 'test-hash')
    RETURNING id, email
  `);
  const memberId = usersResult.rows.find((user) => user.email === 'location-member@example.test').id;
  const viewerId = usersResult.rows.find((user) => user.email === 'location-viewer@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'location-outsider@example.test').id;
  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES ($1, $2, 'Ubicaciones', 'private')
     RETURNING id`,
    [owner.workspace_id, owner.id]
  );
  const boardId = boardResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'viewer')`,
    [boardId, owner.id, memberId, viewerId]
  );
  const columnResult = await pool.query(
    `INSERT INTO columns (user_id, board_id, name, color, position_order)
     VALUES ($1, $2, 'Visitas', '#123456', 0)
     RETURNING id`,
    [owner.id, boardId]
  );
  const task = await tasksService.createTask(owner.id, {
    name: 'Visitar oficina',
    description: '',
    column_id: columnResult.rows[0].id,
    member_ids: []
  }, boardId);
  const selection = {
    address_text: 'Plaza Grande, Quito, Ecuador',
    location_name: 'Plaza Grande',
    place_id: 'geoapify-place-1',
    latitude: -0.220164,
    longitude: -78.512327
  };
  const selectionToken = locationsService.signSelection(selection, {
    userId: memberId,
    boardId,
    taskId: task.id
  });

  const location = await locationsService.updateLocation(memberId, boardId, task.id, {
    address_text: selection.address_text,
    selection_token: selectionToken
  });
  assert.equal(location.address_text, selection.address_text);
  assert.equal(location.latitude, selection.latitude);
  assert.equal(location.longitude, selection.longitude);

  const visibleTask = (await tasksService.getAllActive(viewerId, boardId))
    .find((candidate) => candidate.id === task.id);
  assert.equal(visibleTask.location_name, 'Plaza Grande');
  assert.equal(Number(visibleTask.latitude), selection.latitude);
  await assert.rejects(
    locationsService.updateLocation(viewerId, boardId, task.id, { address_text: 'No permitido' }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    locationsService.searchLocations(outsiderId, boardId, task.id, 'Plaza Grande'),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    locationsService.updateLocation(owner.id, boardId, task.id, {
      address_text: selection.address_text,
      selection_token: selectionToken
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    pool.query(
      'UPDATE tasks SET latitude = 91, longitude = 10 WHERE id = $1',
      [task.id]
    ),
    (error) => error.code === '23514'
  );

  const activityResult = await pool.query(
    `SELECT action, metadata FROM board_activities
     WHERE board_id = $1 AND task_id = $2 AND action = 'card.location_changed'`,
    [boardId, task.id]
  );
  assert.equal(activityResult.rowCount, 1);
  assert.deepEqual(activityResult.rows[0].metadata, {
    task_id: task.id,
    has_coordinates: true
  });
  assert.equal(JSON.stringify(activityResult.rows[0].metadata).includes('Plaza'), false);

  const removed = await locationsService.updateLocation(owner.id, boardId, task.id, {
    address_text: null
  });
  assert.equal(removed.address_text, null);
  assert.equal(removed.latitude, null);
  assert.equal(removed.location_updated_at, null);
});
