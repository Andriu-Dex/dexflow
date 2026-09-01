const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const columnsRepository = require('../src/repositories/columns.repository');
const tasksRepository = require('../src/repositories/tasks.repository');

function useClient(context, query) {
  let released = false;
  const originalConnect = pool.connect;
  pool.connect = async () => ({
    query,
    release() {
      released = true;
    }
  });
  context.after(() => {
    pool.connect = originalConnect;
  });
  return () => released;
}

test('column reorder normalizes every position in one transaction', async (context) => {
  const statements = [];
  const updates = [];
  const wasReleased = useClient(context, async (sql, parameters = []) => {
    const normalizedSql = sql.replace(/\s+/g, ' ').trim();
    statements.push(normalizedSql);

    if (normalizedSql.startsWith('SELECT id FROM columns WHERE user_id')) {
      return { rows: [{ id: 1 }, { id: 2 }, { id: 3 }], rowCount: 3 };
    }
    if (normalizedSql.startsWith('UPDATE columns')) {
      updates.push(parameters);
      return { rows: [{ id: parameters[1], position_order: parameters[0] }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });

  const result = await columnsRepository.updateOrder(7, 3, 0);

  assert.equal(statements[0], 'BEGIN');
  assert.match(statements[1], /pg_advisory_xact_lock/);
  assert.deepEqual(updates, [[0, 3, 7], [1, 1, 7], [2, 2, 7]]);
  assert.equal(statements.at(-1), 'COMMIT');
  assert.deepEqual(result, { id: 3, position_order: 0 });
  assert.equal(wasReleased(), true);
});

test('column reorder rolls back and releases the connection after a failure', async (context) => {
  const statements = [];
  let updateCount = 0;
  const wasReleased = useClient(context, async (sql) => {
    const normalizedSql = sql.replace(/\s+/g, ' ').trim();
    statements.push(normalizedSql);

    if (normalizedSql.startsWith('SELECT id FROM columns WHERE user_id')) {
      return { rows: [{ id: 1 }, { id: 2 }], rowCount: 2 };
    }
    if (normalizedSql.startsWith('UPDATE columns') && ++updateCount === 2) {
      throw new Error('database write failed');
    }
    return { rows: [{ id: 2 }], rowCount: 1 };
  });

  await assert.rejects(columnsRepository.updateOrder(7, 2, 0), /database write failed/);
  assert.equal(statements.at(-1), 'ROLLBACK');
  assert.equal(wasReleased(), true);
});

test('task reorder normalizes source and target columns atomically', async (context) => {
  const statements = [];
  const updates = [];
  const wasReleased = useClient(context, async (sql, parameters = []) => {
    const normalizedSql = sql.replace(/\s+/g, ' ').trim();
    statements.push(normalizedSql);

    if (normalizedSql.startsWith('SELECT id FROM columns WHERE id')) {
      return { rows: [{ id: 20 }], rowCount: 1 };
    }
    if (normalizedSql.startsWith('SELECT id, column_id FROM tasks WHERE id')) {
      return { rows: [{ id: 2, column_id: 10 }], rowCount: 1 };
    }
    if (normalizedSql.startsWith('SELECT id, column_id FROM tasks WHERE user_id')) {
      return {
        rows: [
          { id: 1, column_id: 10 },
          { id: 2, column_id: 10 },
          { id: 3, column_id: 20 },
          { id: 4, column_id: 20 }
        ],
        rowCount: 4
      };
    }
    if (normalizedSql.startsWith('UPDATE tasks')) {
      updates.push(parameters);
      return {
        rows: [{ id: parameters[2], column_id: parameters[0], position_order: parameters[1] }],
        rowCount: 1
      };
    }
    return { rows: [], rowCount: 0 };
  });

  const result = await tasksRepository.reorder(7, 2, 20, 1);

  assert.deepEqual(updates, [
    [10, 0, 1, 7],
    [20, 0, 3, 7],
    [20, 1, 2, 7],
    [20, 2, 4, 7]
  ]);
  assert.equal(statements.at(-1), 'COMMIT');
  assert.deepEqual(result, { id: 2, column_id: 20, position_order: 1 });
  assert.equal(wasReleased(), true);
});
