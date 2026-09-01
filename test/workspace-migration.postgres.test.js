const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('board ownership migration preserves and scopes legacy resources', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(() => pool.end());

  const result = await pool.query(`
    SELECT
      u.id AS user_id,
      w.id AS workspace_id,
      wm.role AS workspace_role,
      b.id AS board_id,
      bm.role AS board_role,
      c.board_id AS column_board_id,
      s.board_id AS subject_board_id,
      p.board_id AS priority_board_id,
      t.board_id AS task_board_id,
      cr.board_id AS rule_board_id,
      us.board_id AS settings_board_id
    FROM users u
    JOIN workspaces w ON w.owner_id = u.id
    JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = u.id
    JOIN boards b ON b.workspace_id = w.id AND b.is_personal = TRUE
    JOIN board_members bm ON bm.board_id = b.id AND bm.user_id = u.id
    JOIN columns c ON c.user_id = u.id
    JOIN subjects s ON s.user_id = u.id
    JOIN priorities p ON p.user_id = u.id
    JOIN tasks t ON t.user_id = u.id
    JOIN color_rules cr ON cr.user_id = u.id
    JOIN user_settings us ON us.user_id = u.id
    WHERE u.email = 'legacy-migration@example.test'
  `);

  assert.equal(result.rowCount, 1);
  const row = result.rows[0];
  assert.equal(row.workspace_role, 'owner');
  assert.equal(row.board_role, 'owner');
  assert.equal(row.column_board_id, row.board_id);
  assert.equal(row.subject_board_id, row.board_id);
  assert.equal(row.priority_board_id, row.board_id);
  assert.equal(row.task_board_id, row.board_id);
  assert.equal(row.rule_board_id, row.board_id);
  assert.equal(row.settings_board_id, row.board_id);
});

test('personal board onboarding creates memberships and board-scoped defaults', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const onboardingRepository = require('../src/repositories/onboarding.repository');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const client = await pool.connect();
  context.after(async () => {
    client.release();
    await pool.end();
  });

  await client.query('BEGIN');
  const userResult = await client.query(
    `INSERT INTO users (email, name, password_hash)
     VALUES ('new-onboarding@example.test', 'Usuario nuevo', 'test-hash')
     RETURNING id, email, name`,
  );
  const user = userResult.rows[0];
  const created = await onboardingRepository.createPersonalBoard(user, client);
  await client.query('COMMIT');

  const scopeResult = await pool.query(`
    SELECT
      (SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $3) AS workspace_role,
      (SELECT role FROM board_members WHERE board_id = $2 AND user_id = $3) AS board_role,
      (SELECT COUNT(*)::int FROM columns WHERE board_id = $2) AS column_count,
      (SELECT COUNT(*)::int FROM subjects WHERE board_id = $2) AS subject_count,
      (SELECT COUNT(*)::int FROM priorities WHERE board_id = $2) AS priority_count,
      (SELECT COUNT(*)::int FROM user_settings WHERE board_id = $2 AND user_id = $3) AS settings_count
  `, [created.workspace.id, created.board.id, user.id]);

  assert.deepEqual(scopeResult.rows[0], {
    workspace_role: 'owner',
    board_role: 'owner',
    column_count: 4,
    subject_count: 5,
    priority_count: 4,
    settings_count: 1
  });
});

test('workspace owners can create boards while regular members cannot', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const boardsRepository = require('../src/repositories/boards.repository');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(() => pool.end());

  const ownerResult = await pool.query(`
    SELECT u.id AS user_id, w.id AS workspace_id
    FROM users u
    JOIN workspaces w ON w.owner_id = u.id
    WHERE u.email = 'legacy-migration@example.test'
  `);
  const owner = ownerResult.rows[0];
  const board = await boardsRepository.create(owner.user_id, {
    workspace_id: owner.workspace_id,
    name: 'Segundo tablero',
    description: 'Creado durante la prueba',
    visibility: 'workspace'
  }, pool);

  assert.equal(board.name, 'Segundo tablero');
  assert.equal(board.role, 'owner');
  const membershipResult = await pool.query(
    'SELECT role FROM board_members WHERE board_id = $1 AND user_id = $2',
    [board.id, owner.user_id]
  );
  assert.equal(membershipResult.rows[0].role, 'owner');

  const memberResult = await pool.query(
    `INSERT INTO users (email, name, password_hash)
     VALUES ('workspace-member@example.test', 'Miembro', 'test-hash')
     RETURNING id`
  );
  const memberId = memberResult.rows[0].id;
  await pool.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role)
     VALUES ($1, $2, 'member')`,
    [owner.workspace_id, memberId]
  );

  const unauthorizedBoard = await boardsRepository.create(memberId, {
    workspace_id: owner.workspace_id,
    name: 'No autorizado',
    description: '',
    visibility: 'private'
  }, pool);
  assert.equal(unauthorizedBoard, null);
});

test('board-scoped columns allow members to read and reject viewer mutations', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const columnsService = require('../src/services/columns.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.end();
    await applicationPool.end();
  });

  const boardResult = await pool.query(`
    SELECT u.id AS owner_id, b.id AS board_id
    FROM users u
    JOIN boards b ON b.owner_id = u.id AND b.is_personal = TRUE
    WHERE u.email = 'legacy-migration@example.test'
  `);
  const { owner_id: ownerId, board_id: boardId } = boardResult.rows[0];
  const viewerResult = await pool.query(
    `INSERT INTO users (email, name, password_hash)
     VALUES ('board-viewer@example.test', 'Observador', 'test-hash')
     RETURNING id`
  );
  const viewerId = viewerResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'viewer')`,
    [boardId, viewerId]
  );

  const column = await columnsService.createColumn(ownerId, {
    name: 'Columna compartida',
    color: '#112233',
    is_done: false
  }, boardId);
  assert.equal(column.board_id, boardId);

  const visibleColumns = await columnsService.getAllColumns(viewerId, boardId);
  assert.equal(visibleColumns.some((candidate) => candidate.id === column.id), true);
  await assert.rejects(
    columnsService.createColumn(viewerId, {
      name: 'No permitida',
      color: '#445566',
      is_done: false
    }, boardId),
    (error) => error.statusCode === 403
  );
});
