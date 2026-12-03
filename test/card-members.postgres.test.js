const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('card assignments are board-scoped, multiple and removed with membership', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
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
      ('card-member@example.test', 'Miembro de tarjeta', 'test-hash'),
      ('card-outsider@example.test', 'Persona externa', 'test-hash')
    RETURNING id, email
  `);
  const memberId = usersResult.rows.find((user) => user.email === 'card-member@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'card-outsider@example.test').id;
  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES ($1, $2, 'Asignaciones', 'private')
     RETURNING id`,
    [owner.workspace_id, owner.id]
  );
  const boardId = boardResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'owner'), ($1, $3, 'member')`,
    [boardId, owner.id, memberId]
  );
  const columnResult = await pool.query(
    `INSERT INTO columns (user_id, board_id, name, color, position_order)
     VALUES ($1, $2, 'Pendiente', '#123456', 0)
     RETURNING id`,
    [owner.id, boardId]
  );
  const columnId = columnResult.rows[0].id;
  const labelsResult = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES
       ($1, $2, 'Urgente', '#e2445c'),
       ($1, $2, 'Cliente', '#0073ea')
     RETURNING id, name`,
    [boardId, owner.id]
  );
  const urgentLabelId = labelsResult.rows.find((label) => label.name === 'Urgente').id;
  const clientLabelId = labelsResult.rows.find((label) => label.name === 'Cliente').id;
  const outsiderLabelResult = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES ($1, $2, 'Otro tablero', '#00c875')
     RETURNING id`,
    [owner.personal_board_id, owner.id]
  );
  const outsiderLabelId = outsiderLabelResult.rows[0].id;

  const created = await tasksService.createTask(owner.id, {
    name: 'Tarjeta compartida',
    description: 'Descripción compartida',
    start_at: '2026-09-20T14:00:00.000Z',
    due_at: '2026-09-21T18:00:00.000Z',
    timezone: 'America/Guayaquil',
    reminder_minutes_before: 60,
    is_completed: false,
    column_id: columnId,
    member_ids: [memberId],
    label_ids: [urgentLabelId, clientLabelId]
  }, boardId);
  assert.deepEqual(created.members.map((member) => member.user_id), [memberId]);
  assert.deepEqual(
    created.labels.map((label) => label.id).sort((left, right) => left - right),
    [urgentLabelId, clientLabelId].sort((left, right) => left - right)
  );
  assert.equal(created.description, 'Descripción compartida');
  assert.equal(created.timezone, 'America/Guayaquil');
  const agenda = { offset: 0, search: 'compartida', status: 'pending' };
  const inbox = require('../src/services/inbox.service');
  const unread = { offset: 0, status: 'unread' };
  await inbox.markRead(outsiderId, 'assignment', created.id);
  assert.deepEqual((await inbox.list(outsiderId, unread)).items, []);
  assert.deepEqual((await inbox.list(memberId, unread)).items.map(item => item.task_id), [created.id]);
  await inbox.markRead(memberId, 'assignment', created.id);
  assert.deepEqual((await inbox.list(memberId, unread)).items, []);
  assert.deepEqual((await tasksService.getPersonalTasks(memberId, agenda)).items.map(item => item.id), [created.id]);
  assert.deepEqual((await tasksService.getPersonalTasks(outsiderId, agenda)).items, []);
  assert.deepEqual((await tasksService.getPersonalTasks(memberId, { ...agenda, status: 'completed' })).items, []);

  await assert.rejects(
    tasksService.updateTask(owner.id, created.id, {
      name: created.name,
      notes: '',
      column_id: columnId,
      member_ids: [outsiderId]
    }, boardId),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    tasksService.updateTask(owner.id, created.id, {
      name: created.name,
      description: created.description,
      column_id: columnId,
      member_ids: [memberId],
      label_ids: [outsiderLabelId]
    }, boardId),
    (error) => error.statusCode === 400
  );

  const updated = await tasksService.updateTask(owner.id, created.id, {
    name: created.name,
    description: 'Descripción actualizada',
    start_at: created.start_at.toISOString(),
    due_at: created.due_at.toISOString(),
    timezone: created.timezone,
    reminder_minutes_before: 15,
    is_completed: true,
    column_id: columnId,
    member_ids: [owner.id, memberId],
    label_ids: [urgentLabelId, clientLabelId]
  }, boardId);
  assert.deepEqual(
    updated.members.map((member) => member.user_id).sort((left, right) => left - right),
    [owner.id, memberId].sort((left, right) => left - right)
  );
  assert.equal(updated.description, 'Descripción actualizada');
  assert.equal(updated.reminder_minutes_before, 15);
  assert.ok(updated.completed_at);
  assert.equal(updated.labels.length, 2);

  const listed = await tasksService.getAllActive(memberId, boardId);
  assert.deepEqual(
    listed[0].members.map((member) => member.user_id).sort((left, right) => left - right),
    [owner.id, memberId].sort((left, right) => left - right)
  );
  assert.equal(listed[0].labels.length, 2);

  await pool.query('DELETE FROM labels WHERE id = $1 AND board_id = $2', [urgentLabelId, boardId]);
  const remainingLabels = await pool.query(
    'SELECT label_id FROM card_labels WHERE task_id = $1 ORDER BY label_id',
    [created.id]
  );
  assert.deepEqual(remainingLabels.rows.map((row) => row.label_id), [clientLabelId]);

  await pool.query(
    'DELETE FROM board_members WHERE board_id = $1 AND user_id = $2',
    [boardId, memberId]
  );
  const assignments = await pool.query(
    'SELECT user_id FROM card_members WHERE task_id = $1 ORDER BY user_id',
    [created.id]
  );
  assert.deepEqual(assignments.rows.map((row) => row.user_id), [owner.id]);

  const activities = await pool.query(
    `SELECT metadata
     FROM board_activities
     WHERE board_id = $1 AND action = 'card.members_changed'
     ORDER BY id`,
    [boardId]
  );
  assert.equal(activities.rowCount, 2);
  assert.deepEqual(activities.rows[0].metadata.previous_member_ids, []);
  assert.deepEqual(activities.rows[0].metadata.new_member_ids, [memberId]);

  await tasksService.softDeleteTask(owner.id, created.id, boardId);
  const archived = await tasksService.getArchivedTasks(owner.id, boardId, 10, 0);
  assert.deepEqual(archived.items.map((task) => task.id), [created.id]);
  await tasksService.restoreTask(owner.id, created.id, boardId);
  assert.equal((await tasksService.getAllActive(owner.id, boardId)).length, 1);
  await tasksService.softDeleteTask(owner.id, created.id, boardId);
  await tasksService.hardDeleteTask(owner.id, created.id, boardId);
  const deletedResult = await pool.query('SELECT id FROM tasks WHERE id = $1', [created.id]);
  assert.equal(deletedResult.rowCount, 0);
});
