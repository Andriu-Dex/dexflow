const test = require('node:test');
const assert = require('node:assert/strict');

test('permanent board deletion checks exact names and ownership and preserves durable asset cleanup', {
  skip: process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true' ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  process.env.CLOUDINARY_CLOUD_NAME ||= 'test-cloud';
  process.env.CLOUDINARY_API_KEY ||= 'test-key';
  process.env.CLOUDINARY_API_SECRET ||= 'test-secret';
  const pool = require('../src/config/database');
  const boards = require('../src/services/boards.service');
  const tasks = require('../src/services/tasks.service');
  const attachments = require('../src/services/attachments.service');
  const cleanup = require('../src/services/asset-cleanup.service');
  const adapter = require('../src/integrations/cloudinary.adapter');
  const originalDelete = adapter.deleteAsset;
  context.after(async () => { adapter.deleteAsset = originalDelete; await pool.end(); });
  const users = (await pool.query(`INSERT INTO users (email, name, password_hash)
    VALUES ('board-delete-owner@example.test', 'Owner', 'hash'), ('board-delete-admin@example.test', 'Admin', 'hash'),
    ('board-delete-outsider@example.test', 'Outsider', 'hash') RETURNING id`)).rows;
  const [owner, admin, outsider] = users.map((user) => user.id);
  const workspace = (await pool.query("INSERT INTO workspaces (owner_id, name) VALUES ($1, 'Delete tests') RETURNING id", [owner])).rows[0].id;
  await pool.query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')", [workspace, owner]);
  const board = await boards.createBoard(owner, { workspace_id: workspace, name: 'Proyecto Exacto', description: '', visibility: 'private' });
  const other = await boards.createBoard(owner, { workspace_id: workspace, name: 'Conservar', description: '', visibility: 'private' });
  await pool.query("INSERT INTO board_members (board_id, user_id, role) VALUES ($1, $2, 'admin')", [board.id, admin]);
  const column = (await pool.query('SELECT id FROM columns WHERE board_id = $1 LIMIT 1', [board.id])).rows[0].id;
  const card = (await pool.query("INSERT INTO tasks (user_id, board_id, column_id, name) VALUES ($1, $2, $3, 'Adjuntos') RETURNING id", [owner, board.id, column])).rows[0].id;
  const upload = await attachments.createUpload(owner, board.id, card, { original_name: 'cover.png', mime_type: 'image/png', size_bytes: 10 });
  await pool.query("UPDATE attachments SET status='ready', provider_asset_id='board-delete-test-asset', upload_token_hash=NULL, upload_expires_at=NULL WHERE id=$1", [upload.attachment.id]);
  await pool.query('UPDATE tasks SET cover_attachment_id=$1 WHERE id=$2', [upload.attachment.id, card]);
  const pending = await attachments.createUpload(owner, board.id, card, { original_name: 'pending.png', mime_type: 'image/png', size_bytes: 10 });
  await assert.rejects(boards.deleteBoard(admin, board.id, board.name), { statusCode: 403 });
  await assert.rejects(boards.deleteBoard(outsider, board.id, board.name), { statusCode: 404 });
  for (const wrong of ['proyecto Exacto', 'Proyecto Exacto ', 'Proyecto']) {
    await assert.rejects(boards.deleteBoard(owner, board.id, wrong), { statusCode: 400 });
  }
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM attachments WHERE board_id=$1', [board.id])).rows[0].count, 2);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM asset_cleanup_jobs')).rows[0].count, 0);
  await boards.archiveBoard(owner, board.id);
  assert.deepEqual((await boards.listBoards(owner, { limit: 25, offset: 0, archived: 'archived' })).items.map((item) => item.id), [board.id]);
  assert.deepEqual((await boards.listBoards(owner, { limit: 25, offset: 0, archived: 'active' })).items.map((item) => item.id), [other.id]);
  assert.equal((await boards.listBoards(outsider, { limit: 25, offset: 0, archived: 'archived' })).items.length, 0);
  await boards.deleteBoard(owner, board.id, board.name);
  await assert.rejects(boards.getBoard(owner, board.id), { statusCode: 404 });
  assert.equal((await boards.getBoard(owner, other.id)).name, 'Conservar');
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM tasks WHERE board_id=$1', [board.id])).rows[0].count, 0);
  const jobs = (await pool.query('SELECT *, not_before > CURRENT_TIMESTAMP AS deferred FROM asset_cleanup_jobs ORDER BY id')).rows;
  assert.equal(jobs.length, 2);
  assert.equal(jobs.filter((job) => job.deferred).length, 1);
  assert.ok(jobs.some((job) => job.provider_key === pending.upload.params.folder + '/' + pending.upload.params.public_id));
  adapter.deleteAsset = async () => { throw new Error('Simulated provider outage'); };
  assert.equal(await cleanup.cleanupDeletedAssets(), 0);
  assert.equal((await pool.query('SELECT attempts FROM asset_cleanup_jobs WHERE id=$1', [jobs.find((job) => !job.deferred).id])).rows[0].attempts, 1);
  await pool.query('UPDATE asset_cleanup_jobs SET not_before=CURRENT_TIMESTAMP');
  adapter.deleteAsset = async () => ({ result: 'not found' });
  assert.equal(await cleanup.cleanupDeletedAssets(), 2);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM asset_cleanup_jobs')).rows[0].count, 0);
  const otherColumn = (await pool.query('SELECT id FROM columns WHERE board_id=$1 LIMIT 1', [other.id])).rows[0].id;
  const otherCard = (await pool.query("INSERT INTO tasks (user_id, board_id, column_id, name) VALUES ($1, $2, $3, 'Recuperable') RETURNING id", [owner, other.id, otherColumn])).rows[0].id;
  await pool.query("INSERT INTO board_members (board_id, user_id, role) VALUES ($1, $2, 'viewer')", [other.id, admin]);
  const cardUpload = await attachments.createUpload(owner, other.id, otherCard, { original_name: 'card.png', mime_type: 'image/png', size_bytes: 10 });
  await pool.query("UPDATE attachments SET status='ready', provider_asset_id='card-delete-test-asset', upload_token_hash=NULL, upload_expires_at=NULL WHERE id=$1", [cardUpload.attachment.id]);
  await pool.query('UPDATE tasks SET cover_attachment_id=$1 WHERE id=$2', [cardUpload.attachment.id, otherCard]);
  await assert.rejects(tasks.hardDeleteTask(owner, otherCard, other.id), { statusCode: 404 });
  await tasks.softDeleteTask(owner, otherCard, other.id);
  await assert.rejects(tasks.restoreTask(admin, otherCard, other.id), { statusCode: 403 });
  await assert.rejects(tasks.hardDeleteTask(admin, otherCard, other.id), { statusCode: 403 });
  await assert.rejects(tasks.hardDeleteTask(outsider, otherCard, other.id), { statusCode: 404 });
  await tasks.restoreTask(owner, otherCard, other.id);
  assert.equal((await pool.query('SELECT cover_attachment_id FROM tasks WHERE id=$1', [otherCard])).rows[0].cover_attachment_id, cardUpload.attachment.id);
  assert.equal((await pool.query('SELECT status FROM attachments WHERE id=$1', [cardUpload.attachment.id])).rows[0].status, 'ready');
  await tasks.softDeleteTask(owner, otherCard, other.id);
  const cleanupRepository = require('../src/repositories/asset-cleanup.repository');
  const originalQueue = cleanupRepository.queueCardAssets;
  cleanupRepository.queueCardAssets = async (...args) => { await originalQueue(...args); throw new Error('Simulated cleanup transaction failure'); };
  try {
    await assert.rejects(tasks.hardDeleteTask(owner, otherCard, other.id), /Simulated cleanup transaction failure/);
  } finally { cleanupRepository.queueCardAssets = originalQueue; }
  assert.equal((await pool.query('SELECT cover_attachment_id FROM tasks WHERE id=$1', [otherCard])).rows[0].cover_attachment_id, cardUpload.attachment.id);
  assert.equal((await pool.query('SELECT status FROM attachments WHERE id=$1', [cardUpload.attachment.id])).rows[0].status, 'ready');
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM asset_cleanup_jobs')).rows[0].count, 0);
  await tasks.hardDeleteTask(owner, otherCard, other.id);
  assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM board_activities WHERE board_id=$1 AND action='card.deleted'", [other.id])).rows[0].count, 1);
  assert.equal((await pool.query('SELECT id FROM tasks WHERE id=$1', [otherCard])).rowCount, 0);
  assert.equal((await pool.query('SELECT id FROM attachments WHERE id=$1', [cardUpload.attachment.id])).rowCount, 0);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM asset_cleanup_jobs')).rows[0].count, 1);
  assert.equal(await cleanup.cleanupDeletedAssets(), 1);
  assert.equal((await boards.getBoard(owner, other.id)).name, 'Conservar');
  await boards.deleteBoard(owner, other.id, other.name);
  const listing = await boards.listBoards(owner, { limit: 50, offset: 0 });
  assert.equal(listing.items.length, 0);
  assert.equal(listing.creation_workspace.workspace_id, workspace);
});
