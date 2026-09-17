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
      cm.user_id AS assigned_user_id,
      checklist.board_id AS checklist_board_id,
      checklist_item.title AS checklist_item_title,
      checklist_item.is_completed AS checklist_item_completed,
      checklist_item.position_order AS checklist_item_position,
      cr.board_id AS rule_board_id,
      us.board_id AS settings_board_id
    FROM users u
    JOIN workspaces w ON w.owner_id = u.id
    JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = u.id
    JOIN boards b ON b.workspace_id = w.id AND b.is_personal = TRUE
    JOIN board_members bm ON bm.board_id = b.id AND bm.user_id = u.id
    JOIN columns c ON c.user_id = u.id AND c.board_id = b.id
    JOIN subjects s ON s.user_id = u.id AND s.board_id = b.id
    JOIN priorities p ON p.user_id = u.id AND p.board_id = b.id
    JOIN tasks t ON t.user_id = u.id AND t.board_id = b.id
    JOIN card_members cm ON cm.task_id = t.id AND cm.board_id = b.id
    JOIN checklists checklist ON checklist.task_id = t.id AND checklist.board_id = b.id
    JOIN checklist_items checklist_item
      ON checklist_item.checklist_id = checklist.id AND checklist_item.board_id = b.id
    JOIN color_rules cr ON cr.user_id = u.id AND cr.board_id = b.id
    JOIN user_settings us ON us.user_id = u.id AND us.board_id = b.id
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
  assert.equal(row.assigned_user_id, row.user_id);
  assert.equal(row.checklist_board_id, row.board_id);
  assert.equal(row.checklist_item_title, 'Paso legado');
  assert.equal(row.checklist_item_completed, true);
  assert.equal(row.checklist_item_position, 0);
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
  const boardsService = require('../src/services/boards.service');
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
    `SELECT
       (SELECT role FROM board_members WHERE board_id = $1 AND user_id = $2) AS role,
       (SELECT COUNT(*)::int FROM columns WHERE board_id = $1) AS column_count,
       (SELECT COUNT(*)::int FROM subjects WHERE board_id = $1) AS subject_count,
       (SELECT COUNT(*)::int FROM priorities WHERE board_id = $1) AS priority_count,
       (SELECT COUNT(*)::int FROM user_settings WHERE board_id = $1 AND user_id = $2) AS settings_count`,
    [board.id, owner.user_id]
  );
  assert.deepEqual(membershipResult.rows[0], {
    role: 'owner',
    column_count: 4,
    subject_count: 5,
    priority_count: 4,
    settings_count: 1
  });

  const sourceRelations = await pool.query(
    `SELECT
       (SELECT id FROM columns WHERE board_id = $1 ORDER BY position_order, id LIMIT 1) AS column_id,
       (SELECT id FROM subjects WHERE board_id = $1 ORDER BY id LIMIT 1) AS subject_id,
       (SELECT id FROM priorities WHERE board_id = $1 ORDER BY id LIMIT 1) AS priority_id`,
    [board.id]
  );
  const sourceTask = await pool.query(
    `INSERT INTO tasks (
       user_id, board_id, name, notes, column_id, subject_id, priority_id, position_order,
       address_text, location_name, place_id, latitude, longitude, location_updated_at
     )
     VALUES (
       $1, $2, 'Tarjeta para duplicar', 'Contenido copiado', $3, $4, $5, 0,
       'Plaza Grande, Quito', 'Plaza Grande', 'place-duplicate', -0.220164, -78.512327,
       CURRENT_TIMESTAMP
     )
     RETURNING id`,
    [
      owner.user_id,
      board.id,
      sourceRelations.rows[0].column_id,
      sourceRelations.rows[0].subject_id,
      sourceRelations.rows[0].priority_id
    ]
  );
  const sourceChecklist = await pool.query(
    `INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
     VALUES ($1, $2, 'Lista de entrega', 0, $3)
     RETURNING id`,
    [board.id, sourceTask.rows[0].id, owner.user_id]
  );
  await pool.query(
    `INSERT INTO checklist_items (
       checklist_id, board_id, title, is_completed, position_order, assignee_id, due_at, created_by
     )
     VALUES ($1, $2, 'Paso copiado', TRUE, 0, $3, '2026-10-01T18:00:00.000Z', $3)`,
    [sourceChecklist.rows[0].id, board.id, owner.user_id]
  );
  const sourceLabel = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES ($1, $2, 'Etiqueta copiada', '#0073ea')
     RETURNING id`,
    [board.id, owner.user_id]
  );
  await pool.query(
    `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
     VALUES ($1, $2, $3, $4)`,
    [sourceTask.rows[0].id, board.id, sourceLabel.rows[0].id, owner.user_id]
  );

  const duplicate = await boardsService.duplicateBoard(owner.user_id, board.id, {
    name: 'Segundo tablero (copia)',
    include_cards: true
  });
  const duplicateResult = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM columns WHERE board_id = $1) AS column_count,
       (SELECT COUNT(*)::int FROM subjects WHERE board_id = $1) AS subject_count,
       (SELECT COUNT(*)::int FROM priorities WHERE board_id = $1) AS priority_count,
       (SELECT COUNT(*)::int FROM labels WHERE board_id = $1) AS label_count,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND deleted_at IS NULL) AS task_count,
       (SELECT COUNT(*)::int
        FROM tasks
        WHERE board_id = $1
          AND address_text = 'Plaza Grande, Quito'
          AND latitude = -0.220164
          AND longitude = -78.512327) AS located_task_count,
       (SELECT COUNT(*)::int FROM checklists WHERE board_id = $1) AS checklist_count,
       (SELECT COUNT(*)::int FROM checklist_items WHERE board_id = $1) AS checklist_item_count,
       (SELECT COUNT(*)::int
        FROM checklist_items
        WHERE board_id = $1 AND assignee_id = $2 AND due_at = '2026-10-01T18:00:00.000Z')
        AS preserved_checklist_item_count,
       (SELECT COUNT(*)::int
        FROM card_labels cl
        JOIN tasks t ON t.id = cl.task_id
        JOIN labels l ON l.id = cl.label_id
        WHERE t.board_id = $1 AND cl.board_id = $1 AND l.board_id = $1) AS card_label_count,
       (SELECT COUNT(*)::int
        FROM tasks t
        JOIN columns c ON c.id = t.column_id
        LEFT JOIN subjects s ON s.id = t.subject_id
        LEFT JOIN priorities p ON p.id = t.priority_id
        WHERE t.board_id = $1
          AND (c.board_id <> $1 OR s.board_id <> $1 OR p.board_id <> $1)) AS cross_board_relations`,
    [duplicate.id, owner.user_id]
  );
  assert.deepEqual(duplicateResult.rows[0], {
    column_count: 4,
    subject_count: 5,
    priority_count: 4,
    label_count: 1,
    task_count: 1,
    located_task_count: 1,
    checklist_count: 1,
    checklist_item_count: 1,
    preserved_checklist_item_count: 1,
    card_label_count: 1,
    cross_board_relations: 0
  });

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
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'admin')`,
    [board.id, memberId]
  );

  const renamed = await boardsService.updateBoard(memberId, board.id, {
    name: 'Tablero administrado',
    description: 'Actualizado por un administrador',
    visibility: 'workspace'
  });
  assert.equal(renamed.name, 'Tablero administrado');
  assert.equal((await boardsService.archiveBoard(memberId, board.id)).is_archived, true);
  assert.equal((await boardsService.restoreBoard(memberId, board.id)).is_archived, false);
  await assert.rejects(
    boardsService.duplicateBoard(memberId, board.id, {
      name: 'Copia fuera de permiso',
      include_cards: true
    }),
    (error) => error.statusCode === 404
  );

  const unauthorizedBoard = await boardsRepository.create(memberId, {
    workspace_id: owner.workspace_id,
    name: 'No autorizado',
    description: '',
    visibility: 'private'
  }, pool);
  assert.equal(unauthorizedBoard, null);
});

test('board-scoped resources allow viewer reads and reject viewer mutations', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const columnsService = require('../src/services/columns.service');
  const tasksService = require('../src/services/tasks.service');
  const settingsService = require('../src/services/settings.service');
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
  const task = await tasksService.createTask(ownerId, {
    name: 'Tarea compartida',
    notes: '',
    due_date: null,
    assignee: '',
    column_id: column.id,
    subject_id: null,
    priority_id: null
  }, boardId);
  assert.equal(task.board_id, boardId);
  const visibleTasks = await tasksService.getAllActive(viewerId, boardId);
  assert.equal(visibleTasks.some((candidate) => candidate.id === task.id), true);
  await settingsService.updateSettings(ownerId, boardId, {
    background_type: 'default',
    background_value: null,
    background_opacity: 85,
    custom_image_url: null,
    color_rules_enabled: false,
    last_view: 'map'
  });
  const ownerSettings = await settingsService.getSettings(ownerId, boardId);
  assert.equal(ownerSettings.preferences.last_view, 'map');
  const visibleSettings = await settingsService.getSettings(viewerId, boardId);
  assert.deepEqual(visibleSettings.color_rules, []);
  await assert.rejects(
    columnsService.createColumn(viewerId, {
      name: 'No permitida',
      color: '#445566',
      is_done: false
    }, boardId),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    tasksService.softDeleteTask(viewerId, task.id, boardId),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    settingsService.updateSettings(viewerId, boardId, {
      background_type: 'default',
      background_value: null,
      background_opacity: 85,
      custom_image_url: null,
      color_rules_enabled: false
    }),
    (error) => error.statusCode === 403
  );
});
