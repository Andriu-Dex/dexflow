const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('concurrent task moves preserve contiguous positions in PostgreSQL', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString, 'TEST_DATABASE_URL is required for integration tests');

  const databaseName = new URL(connectionString).pathname.slice(1).toLowerCase();
  assert.match(databaseName, /test/, 'Integration tests require a database name containing "test"');

  process.env.DATABASE_URL = connectionString;
  process.env.JWT_SECRET ||= 'integration-test-secret-that-is-never-used-in-production';

  const { Pool } = require('pg');
  const verificationPool = new Pool({ connectionString });
  const applicationPool = require('../src/config/database');
  const tasksRepository = require('../src/repositories/tasks.repository');
  const email = `ordering-${crypto.randomUUID()}@example.test`;
  let userId;

  context.after(async () => {
    if (userId) {
      await verificationPool.query('DELETE FROM users WHERE id = $1', [userId]);
    }
    await verificationPool.end();
    await applicationPool.end();
  });

  const userResult = await verificationPool.query(
    'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id',
    [email, 'Ordering test', 'not-a-real-password-hash']
  );
  userId = userResult.rows[0].id;

  const columnsResult = await verificationPool.query(
    `INSERT INTO columns (user_id, name, color, position_order)
     VALUES ($1, 'Source', '#111111', 0), ($1, 'Target', '#222222', 1)
     RETURNING id, name`,
    [userId]
  );
  const sourceColumnId = columnsResult.rows.find((column) => column.name === 'Source').id;
  const targetColumnId = columnsResult.rows.find((column) => column.name === 'Target').id;

  const tasksResult = await verificationPool.query(
    `INSERT INTO tasks (user_id, name, column_id, position_order)
     VALUES
       ($1, 'Source A', $2, 0),
       ($1, 'Source B', $2, 1),
       ($1, 'Target A', $3, 0),
       ($1, 'Target B', $3, 1)
     RETURNING id, name`,
    [userId, sourceColumnId, targetColumnId]
  );
  const sourceAId = tasksResult.rows.find((task) => task.name === 'Source A').id;
  const sourceBId = tasksResult.rows.find((task) => task.name === 'Source B').id;

  const movedTasks = await Promise.all([
    tasksRepository.reorder(userId, sourceAId, targetColumnId, 0),
    tasksRepository.reorder(userId, sourceBId, targetColumnId, 1)
  ]);
  assert.equal(movedTasks.every(Boolean), true);

  const orderedTasks = await verificationPool.query(
    `SELECT id, column_id, position_order
     FROM tasks
     WHERE user_id = $1 AND deleted_at IS NULL
     ORDER BY column_id, position_order, id`,
    [userId]
  );

  const positionsByColumn = new Map();
  for (const task of orderedTasks.rows) {
    const positions = positionsByColumn.get(task.column_id) || [];
    positions.push(task.position_order);
    positionsByColumn.set(task.column_id, positions);
  }

  for (const positions of positionsByColumn.values()) {
    assert.deepEqual(positions, positions.map((_, index) => index));
  }
  assert.equal(new Set(orderedTasks.rows.map((task) => task.id)).size, 4);
});
