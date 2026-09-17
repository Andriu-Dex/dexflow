const test = require('node:test');
const assert = require('node:assert/strict');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('card copy and move preserve safe data across authorized boards', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const checklistsService = require('../src/services/checklists.service');
  const commentsService = require('../src/services/comments.service');
  const locationsService = require('../src/services/locations.service');
  const tasksService = require('../src/services/tasks.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.end();
    await applicationPool.end();
  });

  const ownerResult = await pool.query(`
    SELECT user_account.id, board.workspace_id
    FROM users AS user_account
    JOIN boards AS board
      ON board.owner_id = user_account.id AND board.is_personal = TRUE
    WHERE user_account.email = 'legacy-migration@example.test'
  `);
  const owner = ownerResult.rows[0];
  const usersResult = await pool.query(`
    INSERT INTO users (email, name, password_hash)
    VALUES
      ('transfer-shared@example.test', 'Miembro compartido', 'test-hash'),
      ('transfer-source@example.test', 'Miembro solo origen', 'test-hash'),
      ('transfer-outsider@example.test', 'Persona externa', 'test-hash')
    RETURNING id, email
  `);
  const sharedUserId = usersResult.rows.find((user) => user.email === 'transfer-shared@example.test').id;
  const sourceOnlyUserId = usersResult.rows.find((user) => user.email === 'transfer-source@example.test').id;
  const outsiderId = usersResult.rows.find((user) => user.email === 'transfer-outsider@example.test').id;

  const boardsResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility)
     VALUES
       ($1, $2, 'Origen de transferencias', 'private'),
       ($1, $2, 'Destino de transferencias', 'private')
     RETURNING id, name`,
    [owner.workspace_id, owner.id]
  );
  const sourceBoardId = boardsResult.rows.find((board) => board.name.startsWith('Origen')).id;
  const destinationBoardId = boardsResult.rows.find((board) => board.name.startsWith('Destino')).id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES
       ($1, $3, 'owner'),
       ($1, $4, 'member'),
       ($1, $5, 'member'),
       ($2, $3, 'owner'),
       ($2, $4, 'member')`,
    [sourceBoardId, destinationBoardId, owner.id, sharedUserId, sourceOnlyUserId]
  );
  const columnsResult = await pool.query(
    `INSERT INTO columns (user_id, board_id, name, color, position_order)
     VALUES
       ($1, $2, 'Origen pendiente', '#123456', 0),
       ($1, $2, 'Origen listo', '#234567', 1),
       ($1, $3, 'Destino pendiente', '#345678', 0),
       ($1, $3, 'Destino listo', '#456789', 1)
     RETURNING id, board_id, position_order`,
    [owner.id, sourceBoardId, destinationBoardId]
  );
  const sourceColumnId = columnsResult.rows.find((column) => (
    column.board_id === sourceBoardId && column.position_order === 0
  )).id;
  const sourceSecondColumnId = columnsResult.rows.find((column) => (
    column.board_id === sourceBoardId && column.position_order === 1
  )).id;
  const destinationColumnId = columnsResult.rows.find((column) => (
    column.board_id === destinationBoardId && column.position_order === 0
  )).id;
  const destinationSecondColumnId = columnsResult.rows.find((column) => (
    column.board_id === destinationBoardId && column.position_order === 1
  )).id;

  const subjectsResult = await pool.query(
    `INSERT INTO subjects (user_id, board_id, name, color)
     VALUES
       ($1, $2, 'Diseño', '#111111'),
       ($1, $3, 'Diseño', '#222222')
     RETURNING id, board_id`,
    [owner.id, sourceBoardId, destinationBoardId]
  );
  const prioritiesResult = await pool.query(
    `INSERT INTO priorities (user_id, board_id, name, color, level)
     VALUES
       ($1, $2, 'Alta', '#aa0000', 3),
       ($1, $3, 'Alta', '#bb0000', 3)
     RETURNING id, board_id`,
    [owner.id, sourceBoardId, destinationBoardId]
  );
  const labelsResult = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES
       ($1, $3, 'Cliente', '#010101'),
       ($1, $3, 'Solo origen', '#020202'),
       ($2, $3, 'Cliente', '#030303')
     RETURNING id, board_id, name`,
    [sourceBoardId, destinationBoardId, owner.id]
  );
  const sourceSubjectId = subjectsResult.rows.find((subject) => subject.board_id === sourceBoardId).id;
  const destinationSubjectId = subjectsResult.rows.find((subject) => subject.board_id === destinationBoardId).id;
  const sourcePriorityId = prioritiesResult.rows.find((priority) => priority.board_id === sourceBoardId).id;
  const destinationPriorityId = prioritiesResult.rows.find((priority) => priority.board_id === destinationBoardId).id;
  const sourceLabelIds = labelsResult.rows
    .filter((label) => label.board_id === sourceBoardId)
    .map((label) => label.id);
  const destinationLabelId = labelsResult.rows.find((label) => label.board_id === destinationBoardId).id;

  const sourceTask = await tasksService.createTask(owner.id, {
    name: 'Preparar diseño',
    description: 'Información operativa segura',
    cover_color: '#0073ea',
    column_id: sourceColumnId,
    subject_id: sourceSubjectId,
    priority_id: sourcePriorityId,
    member_ids: [sharedUserId, sourceOnlyUserId],
    label_ids: sourceLabelIds
  }, sourceBoardId);
  await locationsService.updateLocation(owner.id, sourceBoardId, sourceTask.id, {
    address_text: 'Oficina principal, Quito'
  });
  const checklist = await checklistsService.createChecklist(
    owner.id,
    sourceBoardId,
    sourceTask.id,
    'Entrega'
  );
  await checklistsService.createItem(owner.id, sourceBoardId, sourceTask.id, checklist.id, {
    title: 'Revisión compartida',
    assignee_id: sharedUserId
  });
  await checklistsService.createItem(owner.id, sourceBoardId, sourceTask.id, checklist.id, {
    title: 'Revisión privada',
    assignee_id: sourceOnlyUserId
  });
  const comment = await commentsService.createComment(
    sourceOnlyUserId,
    sourceBoardId,
    sourceTask.id,
    { content: 'Conversación que no debe cruzar tableros.', mentioned_user_ids: [] }
  );

  const copied = await tasksService.copyTask(owner.id, sourceTask.id, {
    destination_board_id: destinationBoardId,
    destination_column_id: destinationColumnId,
    name: 'Copia para destino'
  }, sourceBoardId);
  assert.equal(copied.task.name, 'Copia para destino');
  assert.equal(copied.task.cover_color, '#0073ea');
  assert.equal(copied.task.address_text, 'Oficina principal, Quito');
  assert.equal(copied.task.subject_id, destinationSubjectId);
  assert.equal(copied.task.priority_id, destinationPriorityId);
  assert.deepEqual(copied.task.members.map((member) => member.user_id), [sharedUserId]);
  assert.deepEqual(copied.task.labels.map((label) => label.id), [destinationLabelId]);
  const copiedChecklist = await checklistsService.listChecklists(
    owner.id,
    destinationBoardId,
    copied.task.id
  );
  assert.deepEqual(copiedChecklist[0].items.map((item) => item.assignee_id), [
    sharedUserId,
    null
  ]);
  const copiedComments = await pool.query(
    'SELECT COUNT(*)::int AS total FROM comments WHERE board_id = $1 AND task_id = $2',
    [destinationBoardId, copied.task.id]
  );
  assert.equal(copiedComments.rows[0].total, 0);

  const movedWithinBoard = await tasksService.moveTask(owner.id, sourceTask.id, {
    destination_board_id: sourceBoardId,
    destination_column_id: sourceSecondColumnId
  }, sourceBoardId);
  assert.equal(movedWithinBoard.task.id, sourceTask.id);
  assert.equal(movedWithinBoard.task.column_id, sourceSecondColumnId);
  const existingComment = await pool.query(
    'SELECT content FROM comments WHERE id = $1 AND task_id = $2',
    [comment.id, sourceTask.id]
  );
  assert.equal(existingComment.rows[0].content, 'Conversación que no debe cruzar tableros.');

  const updatedCover = await tasksService.updateTask(owner.id, sourceTask.id, {
    name: 'Preparar diseño',
    description: 'Información operativa segura',
    cover_color: '#e2445c',
    column_id: sourceSecondColumnId,
    subject_id: sourceSubjectId,
    priority_id: sourcePriorityId
  }, sourceBoardId);
  assert.equal(updatedCover.cover_color, '#e2445c');

  const movedAcrossBoards = await tasksService.moveTask(owner.id, sourceTask.id, {
    destination_board_id: destinationBoardId,
    destination_column_id: destinationSecondColumnId
  }, sourceBoardId);
  assert.notEqual(movedAcrossBoards.task.id, sourceTask.id);
  assert.equal(movedAcrossBoards.source_archived, true);
  assert.equal(movedAcrossBoards.task.cover_color, '#e2445c');
  assert.equal(movedAcrossBoards.task.address_text, 'Oficina principal, Quito');
  const sourceState = await pool.query(
    'SELECT deleted_at FROM tasks WHERE id = $1 AND board_id = $2',
    [sourceTask.id, sourceBoardId]
  );
  assert.notEqual(sourceState.rows[0].deleted_at, null);
  const retainedComment = await pool.query(
    'SELECT content FROM comments WHERE id = $1 AND task_id = $2 AND board_id = $3',
    [comment.id, sourceTask.id, sourceBoardId]
  );
  assert.equal(retainedComment.rowCount, 1);
  const destinationDiscussion = await pool.query(
    'SELECT COUNT(*)::int AS total FROM comments WHERE task_id = $1 AND board_id = $2',
    [movedAcrossBoards.task.id, destinationBoardId]
  );
  assert.equal(destinationDiscussion.rows[0].total, 0);
  await assert.rejects(
    pool.query('UPDATE tasks SET cover_color = $1 WHERE id = $2', ['red', copied.task.id]),
    (error) => error.code === '23514'
  );

  await assert.rejects(
    tasksService.copyTask(outsiderId, sourceTask.id, {
      destination_board_id: destinationBoardId,
      destination_column_id: destinationColumnId
    }, sourceBoardId),
    (error) => error.statusCode === 404
  );
});
