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
