const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('checklists are board-scoped, ordered and preserve fields when converted', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const checklistsService = require('../src/services/checklists.service');
  const membersService = require('../src/services/members.service');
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
      ('checklist-member@example.test', 'Responsable checklist', 'test-hash'),
      ('checklist-viewer@example.test', 'Observador checklist', 'test-hash'),
      ('checklist-outsider@example.test', 'Persona externa checklist', 'test-hash')
    RETURNING id, email
  `);
  const memberId = usersResult.rows.find((user) => user.email === 'checklist-member@example.test').id;
  const viewerId = usersResult.rows.find((user) => user.email === 'checklist-viewer@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'checklist-outsider@example.test').id;
  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES ($1, $2, 'Pruebas de checklist', 'private')
     RETURNING id`,
    [owner.workspace_id, owner.id]
  );
  const boardId = boardResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'viewer')`,
    [boardId, owner.id, memberId, viewerId]
  );
  const columnsResult = await pool.query(
    `INSERT INTO columns (user_id, board_id, name, color, position_order)
     VALUES
       ($1, $2, 'Pendiente', '#123456', 0),
       ($1, $2, 'En curso', '#654321', 1)
     RETURNING id, position_order`,
    [owner.id, boardId]
  );
  const firstColumnId = columnsResult.rows.find((column) => column.position_order === 0).id;
  const secondColumnId = columnsResult.rows.find((column) => column.position_order === 1).id;
  const task = await tasksService.createTask(owner.id, {
    name: 'Entrega principal',
    description: '',
    column_id: firstColumnId,
    member_ids: []
  }, boardId);

  const firstChecklist = await checklistsService.createChecklist(
    owner.id,
    boardId,
    task.id,
    'Preparación'
  );
  const secondChecklist = await checklistsService.createChecklist(
    owner.id,
    boardId,
    task.id,
    'Publicación'
  );
  await checklistsService.reorderChecklist(
    owner.id,
    boardId,
    task.id,
    secondChecklist.id,
    0
  );

  const dueAt = '2026-10-08T16:30:00.000Z';
  const assignedItem = await checklistsService.createItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    { title: 'Revisar contenido', assignee_id: memberId, due_at: dueAt }
  );
  const secondItem = await checklistsService.createItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    { title: 'Confirmar entrega' }
  );
  await assert.rejects(
    checklistsService.createItem(owner.id, boardId, task.id, firstChecklist.id, {
      title: 'Asignación inválida',
      assignee_id: outsiderId
    }),
    (error) => error.statusCode === 400
  );

  const visibleToViewer = await checklistsService.listChecklists(viewerId, boardId, task.id);
  assert.deepEqual(visibleToViewer.map((checklist) => checklist.title), ['Publicación', 'Preparación']);
  await assert.rejects(
    checklistsService.createChecklist(viewerId, boardId, task.id, 'No permitido'),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    checklistsService.listChecklists(owner.id, owner.personal_board_id, task.id),
    (error) => error.statusCode === 404
  );

  await checklistsService.reorderItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    secondItem.id,
    0
  );
  await checklistsService.updateItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    secondItem.id,
    { is_completed: true }
  );
  const ordered = await checklistsService.listChecklists(owner.id, boardId, task.id);
  const preparation = ordered.find((checklist) => checklist.id === firstChecklist.id);
  assert.deepEqual(preparation.items.map((item) => item.id), [secondItem.id, assignedItem.id]);
  assert.equal(preparation.items[0].is_completed, true);
  const taskWithProgress = (await tasksService.getAllActive(owner.id, boardId))
    .find((candidate) => candidate.id === task.id);
  assert.equal(taskWithProgress.checklist_total, 2);
  assert.equal(taskWithProgress.checklist_completed, 1);

  const converted = await checklistsService.convertItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    assignedItem.id,
    secondColumnId
  );
  assert.equal(converted.name, 'Revisar contenido');
  assert.equal(converted.column_id, secondColumnId);
  assert.equal(converted.due_at.toISOString(), dueAt);
  const convertedMembers = await pool.query(
    'SELECT user_id FROM card_members WHERE task_id = $1',
    [converted.id]
  );
  assert.deepEqual(convertedMembers.rows.map((row) => row.user_id), [memberId]);

  const remainingAssignedItem = await checklistsService.createItem(
    owner.id,
    boardId,
    task.id,
    firstChecklist.id,
    { title: 'Responsable removible', assignee_id: memberId }
  );
  await membersService.removeMember(owner.id, boardId, memberId);
  const clearedAssignment = await pool.query(
    'SELECT assignee_id FROM checklist_items WHERE id = $1',
    [remainingAssignedItem.id]
  );
  assert.equal(clearedAssignment.rows[0].assignee_id, null);
  await assert.rejects(
    pool.query(
      'UPDATE checklist_items SET assignee_id = $1 WHERE id = $2',
      [memberId, remainingAssignedItem.id]
    ),
    (error) => error.code === '23503'
  );

  const conversionActivity = await pool.query(
    `SELECT metadata
     FROM board_activities
     WHERE board_id = $1 AND action = 'checklist.item_converted'`,
    [boardId]
  );
  assert.equal(conversionActivity.rowCount, 1);
  assert.equal(conversionActivity.rows[0].metadata.created_task_id, converted.id);
});
