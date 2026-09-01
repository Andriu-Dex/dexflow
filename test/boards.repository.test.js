const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const boardsRepository = require('../src/repositories/boards.repository');

function useClient(context, query) {
  const originalConnect = pool.connect;
  let released = false;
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

test('board creation and owner membership commit atomically', async (context) => {
  const statements = [];
  const wasReleased = useClient(context, async (sql) => {
    const statement = sql.replace(/\s+/g, ' ').trim();
    statements.push(statement);
    if (statement.startsWith('INSERT INTO boards')) {
      return {
        rows: [{ id: 20, workspace_id: 3, owner_id: 7, name: 'Proyecto' }],
        rowCount: 1
      };
    }
    return { rows: [], rowCount: 1 };
  });

  const board = await boardsRepository.create(7, {
    workspace_id: 3,
    name: 'Proyecto',
    description: '',
    visibility: 'private'
  });

  assert.equal(statements[0], 'BEGIN');
  assert.match(statements[1], /wm\.role IN \('owner', 'admin'\)/);
  assert.match(statements[2], /INSERT INTO board_members/);
  assert.equal(statements.at(-1), 'COMMIT');
  assert.equal(board.role, 'owner');
  assert.equal(wasReleased(), true);
});

test('board creation rolls back when workspace permission is absent', async (context) => {
  const statements = [];
  const wasReleased = useClient(context, async (sql) => {
    const statement = sql.replace(/\s+/g, ' ').trim();
    statements.push(statement);
    if (statement.startsWith('INSERT INTO boards')) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });

  const board = await boardsRepository.create(7, {
    workspace_id: 99,
    name: 'No permitido',
    description: '',
    visibility: 'private'
  });

  assert.equal(board, null);
  assert.equal(statements.at(-1), 'ROLLBACK');
  assert.equal(statements.some((statement) => statement.includes('board_members')), false);
  assert.equal(wasReleased(), true);
});
