const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');

require('dotenv').config({ quiet: true });

const localHosts = new Set(['localhost', '127.0.0.1', '::1']);

function runNode(argumentsList, environment) {
  const result = spawnSync(process.execPath, argumentsList, {
    cwd: path.join(__dirname, '..'),
    env: environment,
    stdio: 'inherit'
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Child process exited with status ${result.status}`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required');
  }

  const sourceUrl = new URL(process.env.DATABASE_URL);
  if (!localHosts.has(sourceUrl.hostname)) {
    throw new Error('Temporary integration databases can only be created on local PostgreSQL');
  }

  const databaseName = `dexflow_test_${process.pid}_${crypto.randomBytes(4).toString('hex')}`;
  const adminUrl = new URL(sourceUrl);
  adminUrl.pathname = '/postgres';
  const testUrl = new URL(sourceUrl);
  testUrl.pathname = `/${databaseName}`;
  const adminPool = new Pool({ connectionString: adminUrl.toString(), max: 1 });
  let databaseCreated = false;

  try {
    await adminPool.query(`CREATE DATABASE "${databaseName}"`);
    databaseCreated = true;
    console.log(`Temporary PostgreSQL database created: ${databaseName}`);

    const fixturePool = new Pool({ connectionString: testUrl.toString(), max: 1 });
    try {
      const legacySchema = await fs.readFile(path.join(__dirname, '..', 'src', 'schema.sql'), 'utf8');
      await fixturePool.query(legacySchema);
      const userResult = await fixturePool.query(
        `INSERT INTO users (email, name, password_hash)
         VALUES ('legacy-migration@example.test', 'Usuario legado', 'test-hash')
         RETURNING id`
      );
      const userId = userResult.rows[0].id;
      const columnResult = await fixturePool.query(
        `INSERT INTO columns (user_id, name, color, position_order)
         VALUES ($1, 'Lista legada', '#123456', 0)
         RETURNING id`,
        [userId]
      );
      const subjectResult = await fixturePool.query(
        `INSERT INTO subjects (user_id, name, color)
         VALUES ($1, 'Materia legada', '#654321')
         RETURNING id`,
        [userId]
      );
      const priorityResult = await fixturePool.query(
        `INSERT INTO priorities (user_id, name, color, level)
         VALUES ($1, 'Prioridad legada', '#abcdef', 1)
         RETURNING id`,
        [userId]
      );
      const taskResult = await fixturePool.query(
        `INSERT INTO tasks (
           user_id, name, assignee, column_id, subject_id, priority_id, position_order
         )
         VALUES ($1, 'Tarea legada', 'legacy-migration@example.test', $2, $3, $4, 0)
         RETURNING id`,
        [userId, columnResult.rows[0].id, subjectResult.rows[0].id, priorityResult.rows[0].id]
      );
      await fixturePool.query(
        `INSERT INTO subtasks (task_id, title, is_completed, position_order)
         VALUES ($1, 'Paso legado', TRUE, 7)`,
        [taskResult.rows[0].id]
      );
      await fixturePool.query('INSERT INTO user_settings (user_id) VALUES ($1)', [userId]);
      await fixturePool.query(
        `INSERT INTO color_rules (user_id, target, column_name, value_text, color)
         VALUES ($1, 'subject', 'Materia', 'Materia legada', '#123456')`,
        [userId]
      );
    } finally {
      await fixturePool.end();
    }

    const testEnvironment = {
      ...process.env,
      DATABASE_URL: testUrl.toString(),
      TEST_DATABASE_URL: testUrl.toString(),
      RUN_DATABASE_INTEGRATION_TESTS: 'true',
      JWT_SECRET: process.env.JWT_SECRET || 'local-integration-test-secret'
    };

    runNode(['src/database/migrate.js'], testEnvironment);
    runNode([
      '--test',
      'test/attachments.postgres.test.js',
      'test/invitations.postgres.test.js',
      'test/locations.postgres.test.js',
      'test/card-members.postgres.test.js',
      'test/card-transfers.postgres.test.js',
      'test/checklists.postgres.test.js',
      'test/comments.postgres.test.js',
      'test/board-portability.postgres.test.js',
      'test/ordering.postgres.test.js',
      'test/personalization.postgres.test.js',
      'test/board-deletion.postgres.test.js',
      'test/workspace-migration.postgres.test.js'
    ], testEnvironment);
  } finally {
    if (databaseCreated) {
      await adminPool.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
        [databaseName]
      );
      await adminPool.query(`DROP DATABASE "${databaseName}"`);
      console.log(`Temporary PostgreSQL database removed: ${databaseName}`);
    }
    await adminPool.end();
  }
}

main().catch((error) => {
  console.error(`PostgreSQL integration test failed: ${error.message}`);
  process.exitCode = 1;
});
