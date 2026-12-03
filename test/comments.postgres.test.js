const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('comments and card activity enforce authorship, mentions and board permissions', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const commentsService = require('../src/services/comments.service');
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
      ('comment-member@example.test', 'Miembro comentador', 'test-hash'),
      ('comment-viewer@example.test', 'Observador de comentarios', 'test-hash'),
      ('comment-outsider@example.test', 'Persona externa a comentarios', 'test-hash')
    RETURNING id, email
  `);
  const memberId = usersResult.rows.find((user) => user.email === 'comment-member@example.test').id;
  const viewerId = usersResult.rows.find((user) => user.email === 'comment-viewer@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'comment-outsider@example.test').id;
  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES ($1, $2, 'Comentarios', 'private')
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
    name: 'Tarjeta comentada',
    description: '',
    column_id: columnResult.rows[0].id,
    member_ids: []
  }, boardId);

  const ownerComment = await commentsService.createComment(owner.id, boardId, task.id, {
    content: 'Hola @Miembro comentador, revisa este punto.',
    mentioned_user_ids: [memberId]
  });
  await assert.rejects(
    commentsService.createComment(owner.id, boardId, task.id, {
      content: 'Mención inválida',
      mentioned_user_ids: [outsiderId]
    }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    commentsService.updateComment(memberId, boardId, task.id, ownerComment.id, {
      content: 'No debo editar esto',
      mentioned_user_ids: []
    }),
    (error) => error.statusCode === 403
  );
  await commentsService.updateComment(owner.id, boardId, task.id, ownerComment.id, {
    content: 'Mención existente',
    mentioned_user_ids: [memberId]
  });
  const inbox = require('../src/services/inbox.service');
  const unread = { offset: 0, status: 'unread' };
  assert.deepEqual((await inbox.list(memberId, unread)).items.map(item => item.kind), ['mention']);
  assert.equal((await inbox.list(memberId, unread)).unread, 1);
  await inbox.markAllRead(outsiderId);
  assert.equal((await inbox.list(memberId, unread)).unread, 1);
  await inbox.markAllRead(memberId);
  await commentsService.updateComment(owner.id, boardId, task.id, ownerComment.id, {
    content: 'Hola @Miembro comentador, el punto fue actualizado.',
    mentioned_user_ids: [memberId]
  });
  assert.deepEqual((await inbox.list(memberId, unread)).items, []);
  const memberComment = await commentsService.createComment(memberId, boardId, task.id, {
    content: 'Revisión terminada.',
    mentioned_user_ids: []
  });

  const viewerTimeline = await commentsService.listTimeline(viewerId, boardId, task.id, {
    limit: 2,
    offset: 0
  });
  assert.equal(viewerTimeline.items.length, 2);
  assert.equal(viewerTimeline.pagination.has_more, true);
  const fullTimeline = await commentsService.listTimeline(owner.id, boardId, task.id, {
    limit: 25,
    offset: 0
  });
  const comments = fullTimeline.items.filter((entry) => entry.entry_type === 'comment');
  assert.equal(comments.length, 2);
  assert.deepEqual(
    comments.find((entry) => entry.entry_id === ownerComment.id).mentions.map((mention) => mention.user_id),
    [memberId]
  );
  assert.equal(
    fullTimeline.items.some((entry) => entry.entry_type === 'activity' && entry.action === 'card.created'),
    true
  );
  assert.equal(
    fullTimeline.items.some((entry) => entry.action === 'comment.updated'),
    false
  );

  await assert.rejects(
    commentsService.createComment(viewerId, boardId, task.id, {
      content: 'No permitido',
      mentioned_user_ids: []
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    commentsService.listTimeline(owner.id, owner.personal_board_id, task.id, {
      limit: 25,
      offset: 0
    }),
    (error) => error.statusCode === 404
  );

  await commentsService.deleteComment(owner.id, boardId, task.id, memberComment.id);
  const deletedComment = await pool.query(
    'SELECT content, deleted_at FROM comments WHERE id = $1',
    [memberComment.id]
  );
  assert.equal(deletedComment.rows[0].content, '');
  assert.ok(deletedComment.rows[0].deleted_at);
  const deletionActivity = await pool.query(
    `SELECT metadata
     FROM board_activities
     WHERE board_id = $1 AND task_id = $2 AND action = 'comment.deleted'`,
    [boardId, task.id]
  );
  assert.equal(deletionActivity.rowCount, 1);
  assert.equal(JSON.stringify(deletionActivity.rows[0].metadata).includes('Revisión terminada'), false);

  const taskWithCount = (await tasksService.getAllActive(owner.id, boardId))
    .find((candidate) => candidate.id === task.id);
  assert.equal(taskWithCount.comment_count, 1);
});
