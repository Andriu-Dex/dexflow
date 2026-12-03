const test = require('node:test');
const assert = require('node:assert/strict');
const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('column removal preserves active and archived cards; catalogs and widget stay scoped', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const pool = require('../src/config/database');
  context.after(() => pool.end());
  const columns = require('../src/services/columns.service');
  const catalogs = require('../src/services/catalogs.service');
  const widgets = require('../src/services/widget.service');
  const portability = require('../src/services/board-portability.service');
  const owner = (await pool.query("INSERT INTO users (email, name, password_hash) VALUES ('personalization-owner@example.test', 'Propietario', 'hash') RETURNING id")).rows[0].id;
  const viewer = (await pool.query("INSERT INTO users (email, name, password_hash) VALUES ('personalization-viewer@example.test', 'Observador', 'hash') RETURNING id")).rows[0].id;
  const workspace = (await pool.query("INSERT INTO workspaces (owner_id, name) VALUES ($1, 'Personalización') RETURNING id", [owner])).rows[0].id;
  await pool.query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')", [workspace, owner]);
  const board = (await pool.query("INSERT INTO boards (workspace_id, owner_id, name) VALUES ($1, $2, 'Personalización') RETURNING id", [workspace, owner])).rows[0].id;
  const otherBoard = (await pool.query("INSERT INTO boards (workspace_id, owner_id, name) VALUES ($1, $2, 'Otro') RETURNING id", [workspace, owner])).rows[0].id;
  await pool.query("INSERT INTO board_members (board_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'viewer'), ($4, $2, 'owner')", [board, owner, viewer, otherBoard]);
  const source = await columns.createColumn(owner, { name: 'Origen', color: '#123456' }, board);
  const destination = await columns.createColumn(owner, { name: 'Destino', color: '#234567' }, board);
  const foreign = await columns.createColumn(owner, { name: 'Fuera', color: '#345678' }, otherBoard);
  const sourceOption = await catalogs.createSubject(owner, { name: 'Antes', color: '#123456' }, board);
  const targetOption = await catalogs.createSubject(owner, { name: 'Después', color: '#234567' }, board);
  const foreignOption = await catalogs.createSubject(owner, { name: 'Ajena', color: '#345678' }, otherBoard);
  await pool.query(`INSERT INTO tasks (user_id, board_id, column_id, subject_id, name, position_order, deleted_at)
    VALUES ($1, $2, $3, $4, 'Activa', 0, NULL), ($1, $2, $3, $4, 'Papelera', 1, NOW()), ($1, $2, $5, $4, 'Existente', 0, NULL)`, [owner, board, source.id, sourceOption.id, destination.id]);

  await assert.rejects(columns.deleteColumn(viewer, source.id, board, destination.id), { statusCode: 403 });
  await assert.rejects(columns.deleteColumn(owner, source.id, board), { statusCode: 409 });
  await assert.rejects(columns.deleteColumn(owner, source.id, board, foreign.id), { statusCode: 404 });
  assert.equal((await pool.query('SELECT COUNT(*)::int AS total FROM tasks WHERE column_id = $1', [source.id])).rows[0].total, 2);
  await columns.deleteColumn(owner, source.id, board, destination.id);
  const cards = (await pool.query('SELECT name, column_id, position_order, deleted_at FROM tasks WHERE board_id = $1 ORDER BY position_order', [board])).rows;
  assert.deepEqual(cards.map((card) => card.position_order), [0, 1, 2]);
  assert.ok(cards.every((card) => card.column_id === destination.id));
  assert.ok(cards.find((card) => card.name === 'Papelera').deleted_at);
  assert.equal(cards.find((card) => card.name === 'Activa').deleted_at, null);

  const empty = await columns.createColumn(owner, { name: 'Solo papelera', color: '#123456' }, board);
  await pool.query("INSERT INTO tasks (user_id, board_id, column_id, name, deleted_at) VALUES ($1, $2, $3, 'Oculta', NOW())", [owner, board, empty.id]);
  await columns.deleteColumn(owner, empty.id, board);
  assert.equal((await pool.query("SELECT column_id FROM tasks WHERE board_id = $1 AND name = 'Oculta'", [board])).rows[0].column_id, destination.id);
  await assert.rejects(columns.deleteColumn(owner, destination.id, board), { statusCode: 409 });

  await assert.rejects(catalogs.saveSubjectSettings(viewer, board, 'Área'), { statusCode: 403 });
  await catalogs.saveSubjectSettings(owner, board, 'Área');
  assert.equal((await catalogs.getSubjectSettings(viewer, board)).label, 'Área');
  await pool.query("INSERT INTO color_rules (user_id, board_id, target, column_name, value_text, color) VALUES ($1, $2, 'row', 'materia', 'Antes', '#123456')", [owner, board]);
  await catalogs.updateSubject(owner, sourceOption.id, { name: 'Renombrada', color: '#123456' }, board);
  assert.equal((await pool.query('SELECT value_text FROM color_rules WHERE board_id = $1', [board])).rows[0].value_text, 'Renombrada');
  await assert.rejects(catalogs.deleteSubject(owner, sourceOption.id, board, foreignOption.id), { statusCode: 404 });
  await catalogs.deleteSubject(owner, sourceOption.id, board, targetOption.id);
  assert.equal((await pool.query('SELECT value_text FROM color_rules WHERE board_id = $1', [board])).rows[0].value_text, 'Después');
  assert.ok((await pool.query('SELECT subject_id FROM tasks WHERE board_id = $1 AND name <> $2', [board, 'Oculta'])).rows.every((card) => card.subject_id === targetOption.id));
  const exported = await portability.exportBoard(owner, board);
  const label = await catalogs.createLabel(owner, { name: 'Etiqueta', color: '#579bfc' }, board);
  await pool.query('INSERT INTO card_labels (task_id, board_id, label_id, added_by) SELECT id, board_id, $1, $2 FROM tasks WHERE board_id = $3', [label.id, owner, board]);
  assert.equal((await catalogs.getAllLabels(viewer, board)).find((item) => item.id === label.id).card_count, 4);
  await assert.rejects(catalogs.deleteLabel(viewer, label.id, board), { statusCode: 403 });
  await assert.rejects(catalogs.deleteLabel(owner, label.id, otherBoard), { statusCode: 404 });
  await catalogs.updateLabel(owner, label.id, { name: 'Actualizada', color: '#123456' }, board);
  await catalogs.deleteLabel(owner, label.id, board);
  assert.equal((await pool.query('SELECT id FROM tasks WHERE board_id = $1', [board])).rowCount, 4);
  assert.equal((await pool.query('SELECT * FROM card_labels WHERE board_id = $1', [board])).rowCount, 0);
  assert.equal(exported.document.board.settings.subjectLabel, 'Área');
  const preview = await portability.previewImport(owner, workspace, exported.contents, { fileName: 'categories.json', mimeType: 'application/json' });
  const imported = await portability.importBoard(owner, workspace, exported.contents, preview.previewToken, { fileName: 'categories.json', mimeType: 'application/json' });
  assert.equal((await catalogs.getSubjectSettings(owner, imported.board.id)).label, 'Área');
  await catalogs.deleteSubject(owner, targetOption.id, board);
  assert.equal((await pool.query('SELECT id FROM color_rules WHERE board_id = $1', [board])).rowCount, 0);
  assert.ok((await pool.query('SELECT subject_id FROM tasks WHERE board_id = $1', [board])).rows.every((card) => card.subject_id === null));

  const preferences = { images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'], effect: 'spin', duration: 2.3, intensity: 4 };
  await widgets.savePreferences(owner, preferences);
  assert.equal(await widgets.getPreferences(viewer), null);
  const saved = await widgets.getPreferences(owner);
  assert.deepEqual(saved.images, preferences.images);
  assert.equal(Number(saved.duration), 2.3);
  assert.equal(saved.intensity, 4);
  assert.equal(saved.effect, 'spin');
  const backgrounds = require('../src/repositories/settings.repository');
  const original = { background_type: 'image', background_opacity: 20, color_rules_enabled: false };
  await backgrounds.upsert(owner, board, { ...original, background_x: 15, background_y: 90, background_zoom: 250 });
  await backgrounds.upsert(owner, board, { ...original, last_view: 'kanban' });
  const frame = (await backgrounds.findForUser(owner, board)).preferences;
  assert.deepEqual([frame.background_x, frame.background_y, frame.background_zoom], [15, 90, 250]);
});
