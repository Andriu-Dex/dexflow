const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('attachments enforce board scope, write roles and one-use upload authorization', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  process.env.CLOUDINARY_CLOUD_NAME ||= 'test-cloud';
  process.env.CLOUDINARY_API_KEY ||= 'test-key';
  process.env.CLOUDINARY_API_SECRET ||= 'test-secret';

  const { Pool } = require('pg');
  const cloudinary = require('cloudinary').v2;
  const attachmentsService = require('../src/services/attachments.service');
  const tasksService = require('../src/services/tasks.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.end();
    await applicationPool.end();
  });

  const ownerResult = await pool.query(`
    SELECT u.id, b.id AS personal_board_id, b.workspace_id
    FROM users u
    JOIN boards b ON b.owner_id = u.id AND b.is_personal = TRUE
    WHERE u.email = 'legacy-migration@example.test'
  `);
  const owner = ownerResult.rows[0];
  const usersResult = await pool.query(`
    INSERT INTO users (email, name, password_hash)
    VALUES
      ('attachment-member@example.test', 'Miembro adjuntos', 'test-hash'),
      ('attachment-viewer@example.test', 'Observador adjuntos', 'test-hash'),
      ('attachment-outsider@example.test', 'Persona externa adjuntos', 'test-hash')
    RETURNING id, email
  `);
  const memberId = usersResult.rows.find((user) => user.email === 'attachment-member@example.test').id;
  const viewerId = usersResult.rows.find((user) => user.email === 'attachment-viewer@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'attachment-outsider@example.test').id;
  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES ($1, $2, 'Adjuntos', 'private')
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
     VALUES ($1, $2, 'Pendiente', '#123456', 0)
     RETURNING id`,
    [owner.id, boardId]
  );
  const task = await tasksService.createTask(owner.id, {
    name: 'Tarjeta con adjuntos',
    description: '',
    column_id: columnResult.rows[0].id,
    member_ids: []
  }, boardId);

  const link = await attachmentsService.createExternalLink(memberId, boardId, task.id, {
    display_name: 'Documento externo',
    url: 'https://example.test/documento'
  });
  assert.equal(link.kind, 'external_link');
  const viewerList = await attachmentsService.listAttachments(viewerId, boardId, task.id);
  assert.equal(viewerList.length, 1);
  assert.equal(viewerList[0].display_name, 'Documento externo');
  await assert.rejects(
    attachmentsService.createExternalLink(viewerId, boardId, task.id, {
      display_name: 'No permitido',
      url: 'https://example.test/no'
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    attachmentsService.listAttachments(outsiderId, boardId, task.id),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    attachmentsService.createExternalLink(owner.id, owner.personal_board_id, task.id, {
      display_name: 'Cruce de tablero',
      url: 'https://example.test/cross-board'
    }),
    (error) => error.statusCode === 404
  );

  const intent = await attachmentsService.createUpload(owner.id, boardId, task.id, {
    original_name: 'captura.png',
    mime_type: 'image/png',
    size_bytes: 128
  });
  const pendingResult = await pool.query(
    'SELECT * FROM attachments WHERE id = $1',
    [intent.attachment.id]
  );
  const pending = pendingResult.rows[0];
  const responseSignature = cloudinary.utils.api_sign_request(
    { public_id: pending.provider_key, version: 123 },
    process.env.CLOUDINARY_API_SECRET
  );
  await assert.rejects(
    attachmentsService.confirmUpload(memberId, boardId, task.id, pending.id, {
      upload_token: intent.upload.token,
      asset_id: 'asset-id',
      public_id: pending.provider_key,
      resource_type: 'image',
      format: 'png',
      bytes: 128,
      version: 123,
      signature: responseSignature
    }),
    (error) => error.statusCode === 404
  );
  const confirmed = await attachmentsService.confirmUpload(owner.id, boardId, task.id, pending.id, {
    upload_token: intent.upload.token,
    asset_id: 'asset-id',
    public_id: pending.provider_key,
    resource_type: 'image',
    format: 'png',
    bytes: 128,
    version: 123,
    signature: responseSignature
  });
  assert.equal(confirmed.status, 'ready');
  const cover = await attachmentsService.setTaskCover(owner.id, boardId, task.id, pending.id);
  assert.equal(Number(cover.cover_attachment_id), Number(pending.id));
  assert.match(cover.cover_url, /^https:\/\/api\.cloudinary\.com\//);
  const taskWithCover = (await tasksService.getAllActive(viewerId, boardId))
    .find((candidate) => candidate.id === task.id);
  assert.equal(Number(taskWithCover.cover_attachment_id), Number(pending.id));
  assert.match(taskWithCover.cover_url, /^https:\/\/api\.cloudinary\.com\//);
  assert.equal('cover_provider_key' in taskWithCover, false);
  const viewerAccess = await attachmentsService.getAttachmentAccess(
    viewerId,
    boardId,
    task.id,
    pending.id,
    true
  );
  assert.match(viewerAccess.url, /^https:\/\/api\.cloudinary\.com\//);
  await assert.rejects(
    attachmentsService.getAttachmentAccess(outsiderId, boardId, task.id, pending.id, true),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    attachmentsService.setTaskCover(viewerId, boardId, task.id, null),
    (error) => error.statusCode === 403
  );

  const unusualName = 'captura final (revisión) ñ.png';
  const unusualIntent = await attachmentsService.createUpload(owner.id, boardId, task.id, {
    original_name: unusualName,
    mime_type: 'image/png',
    size_bytes: 64
  });
  const unusualRow = await pool.query(
    'SELECT original_name, display_name FROM attachments WHERE id = $1',
    [unusualIntent.attachment.id]
  );
  assert.equal(unusualRow.rows[0].original_name, unusualName);
  assert.equal(unusualRow.rows[0].display_name, unusualName);
  const storageConfig = require('../src/config/env').cloudinary;
  const budget = storageConfig.attachmentBudgetBytes;
  try {
    storageConfig.attachmentBudgetBytes = 1;
    await assert.rejects(attachmentsService.createUpload(owner.id, boardId, task.id, {
      original_name: 'extra.png', mime_type: 'image/png', size_bytes: 2
    }), /espacio disponible/);
  } finally {
    storageConfig.attachmentBudgetBytes = budget;
  }

  const quotaAttempts = await Promise.allSettled(Array.from({ length: 26 }, (_, index) => (
    attachmentsService.createUpload(owner.id, boardId, task.id, {
      original_name: `quota-${index}.png`,
      mime_type: 'image/png',
      size_bytes: 10 * 1024 * 1024
    })
  )));
  assert.equal(quotaAttempts.filter((result) => result.status === 'fulfilled').length, 24);
  assert.equal(quotaAttempts.filter((result) => result.status === 'rejected').length, 2);
  assert.equal(
    quotaAttempts.filter((result) => result.status === 'rejected')
      .every((result) => result.reason.statusCode === 409),
    true
  );
  await assert.rejects(
    attachmentsService.confirmUpload(owner.id, boardId, task.id, pending.id, {
      upload_token: intent.upload.token,
      asset_id: 'asset-id',
      public_id: pending.provider_key,
      resource_type: 'image',
      format: 'png',
      bytes: 128,
      version: 123,
      signature: responseSignature
    }),
    (error) => error.statusCode === 404
  );

  const activityResult = await pool.query(
    `SELECT action FROM board_activities
     WHERE board_id = $1 AND task_id = $2 AND action LIKE 'attachment.%'
     ORDER BY created_at`,
    [boardId, task.id]
  );
  assert.deepEqual(activityResult.rows.map((row) => row.action), [
    'attachment.link_created',
    'attachment.created'
  ]);

  await assert.rejects(
    attachmentsService.deleteAttachment(outsiderId, boardId, task.id, link.id),
    (error) => error.statusCode === 404
  );
  await attachmentsService.deleteAttachment(owner.id, boardId, task.id, link.id);
  assert.equal(
    (await attachmentsService.listAttachments(viewerId, boardId, task.id))
      .some((attachment) => attachment.id === link.id),
    false
  );
});
