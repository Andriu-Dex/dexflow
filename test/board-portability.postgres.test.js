const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION_TESTS === 'true';

test('board export/import round trip is complete, safe and atomic', {
  skip: integrationEnabled ? false : 'Requires an isolated PostgreSQL test database.'
}, async (context) => {
  const { Pool } = require('pg');
  const portabilityService = require('../src/services/board-portability.service');
  const customFieldsService = require('../src/services/custom-fields.service');
  const planningService = require('../src/services/project-planning.service');
  const dependenciesService = require('../src/services/card-dependencies.service');
  const projectToolsService = require('../src/services/project-tools.service');
  const applicationPool = require('../src/config/database');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  context.after(async () => {
    await pool.query('DROP TRIGGER IF EXISTS test_reject_imported_comment ON comments');
    await pool.query('DROP FUNCTION IF EXISTS test_reject_imported_comment()');
    await pool.end();
    await applicationPool.end();
  });

  const ownerResult = await pool.query(`
    SELECT user_account.id, workspace.id AS workspace_id
    FROM users AS user_account
    JOIN workspaces AS workspace ON workspace.owner_id = user_account.id
    WHERE user_account.email = 'legacy-migration@example.test'
  `);
  const owner = ownerResult.rows[0];
  const memberResult = await pool.query(`
    INSERT INTO users (email, name, password_hash)
    VALUES ('portable-member@example.test', 'Miembro Portable', 'test-hash')
    RETURNING id
  `);
  const memberId = memberResult.rows[0].id;
  await pool.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role)
     VALUES ($1, $2, 'member')`,
    [owner.workspace_id, memberId]
  );

  const boardResult = await pool.query(
    `INSERT INTO boards (workspace_id, owner_id, name, description, visibility)
     VALUES ($1, $2, 'Portabilidad Ñ', 'Prueba de ida y vuelta', 'workspace')
     RETURNING id`,
    [owner.workspace_id, owner.id]
  );
  const sourceBoardId = boardResult.rows[0].id;
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'owner'), ($1, $3, 'admin')`,
    [sourceBoardId, owner.id, memberId]
  );
  const listResult = await pool.query(
    `INSERT INTO columns (user_id, board_id, name, color, is_done, position_order)
     VALUES ($1, $2, 'Pendiente', '#123456', FALSE, 0)
     RETURNING id`,
    [owner.id, sourceBoardId]
  );
  const subjectResult = await pool.query(
    `INSERT INTO subjects (user_id, board_id, name, color)
     VALUES ($1, $2, 'Producto', '#234567') RETURNING id`,
    [owner.id, sourceBoardId]
  );
  const priorityResult = await pool.query(
    `INSERT INTO priorities (user_id, board_id, name, color, icon, level)
     VALUES ($1, $2, 'Alta', '#e2445c', '!', 3) RETURNING id`,
    [owner.id, sourceBoardId]
  );
  const labelResult = await pool.query(
    `INSERT INTO labels (board_id, created_by, name, color)
     VALUES ($1, $2, 'Cliente', '#345678') RETURNING id`,
    [sourceBoardId, owner.id]
  );
  await pool.query(
    `INSERT INTO user_settings (
       user_id, board_id, background_type, background_value, background_opacity,
       color_rules_enabled, last_view
     ) VALUES ($1, $2, 'gradient', 'linear-gradient(90deg, #123456 0%, #654321 100%)', 72, TRUE, 'map')`,
    [owner.id, sourceBoardId]
  );
  await pool.query(
    `INSERT INTO color_rules (user_id, board_id, target, column_name, value_text, color)
     VALUES ($1, $2, 'subject', 'Materia', 'Producto', '#456789')`,
    [owner.id, sourceBoardId]
  );
  const taskResult = await pool.query(
    `INSERT INTO tasks (
       user_id, board_id, name, notes, due_date, assignee, column_id, subject_id,
       priority_id, position_order, description, start_at, due_at, timezone,
       reminder_minutes_before, cover_color, address_text, location_name, latitude, longitude,
       location_updated_at
     ) VALUES (
       $1, $2, 'Entrega portátil', 'Descripción', '2026-10-03', 'Legado', $3, $4,
       $5, 0, 'Descripción', '2026-10-02T12:00:00Z', '2026-10-03T12:00:00Z',
       'America/Guayaquil', 30, '#567890', 'Plaza Grande, Quito', 'Plaza Grande',
       -0.220164, -78.512327, CURRENT_TIMESTAMP
     ) RETURNING id`,
    [owner.id, sourceBoardId, listResult.rows[0].id, subjectResult.rows[0].id, priorityResult.rows[0].id]
  );
  const taskId = taskResult.rows[0].id;
  await pool.query(
    `INSERT INTO tasks (
       user_id, board_id, name, notes, assignee, column_id, position_order, description, deleted_at
     ) VALUES ($1, $2, 'Tarjeta archivada', '', '', $3, 0, '', '2026-09-11T10:00:00Z')`,
    [owner.id, sourceBoardId, listResult.rows[0].id]
  );
  await pool.query(
    `INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
     VALUES ($1, $2, $3, $4)`,
    [taskId, sourceBoardId, memberId, owner.id]
  );
  await pool.query(
    `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
     VALUES ($1, $2, $3, $4)`,
    [taskId, sourceBoardId, labelResult.rows[0].id, owner.id]
  );
  const checklistResult = await pool.query(
    `INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
     VALUES ($1, $2, 'Revisión', 0, $3) RETURNING id`,
    [sourceBoardId, taskId, owner.id]
  );
  await pool.query(
    `INSERT INTO checklist_items (
       checklist_id, board_id, title, is_completed, position_order, assignee_id, created_by
     ) VALUES ($1, $2, 'Aprobar', TRUE, 0, $3, $4)`,
    [checklistResult.rows[0].id, sourceBoardId, memberId, owner.id]
  );
  await pool.query(
    `INSERT INTO attachments (
       board_id, task_id, uploader_id, kind, status, display_name, external_url
     ) VALUES ($1, $2, $3, 'external_link', 'ready', 'Especificación', 'https://example.test/spec')`,
    [sourceBoardId, taskId, owner.id]
  );
  await pool.query(
    `INSERT INTO attachments (
       board_id, task_id, uploader_id, kind, status, display_name, original_name, mime_type,
       extension, size_bytes, provider, provider_asset_id, provider_key, resource_type, delivery_type
     ) VALUES (
       $1, $2, $3, 'file', 'ready', 'Privado.pdf', 'Privado.pdf', 'application/pdf',
       'pdf', 2048, 'cloudinary', 'portable-test-asset', 'private/provider/key', 'raw', 'authenticated'
     )`,
    [sourceBoardId, taskId, owner.id]
  );
  const commentResult = await pool.query(
    `INSERT INTO comments (
       board_id, task_id, author_id, content, source_author_name, source_author_email,
       source_created_at, created_at, updated_at
     ) VALUES (
       $1, $2, $3, 'Comentario importable', 'Persona externa', 'external@example.test',
       '2026-09-10T10:00:00Z', '2026-09-10T10:00:00Z', '2026-09-10T10:00:00Z'
     ) RETURNING id`,
    [sourceBoardId, taskId, owner.id]
  );
  await pool.query(
    `INSERT INTO comment_mentions (comment_id, board_id, mentioned_user_id)
     VALUES ($1, $2, $3)`,
    [commentResult.rows[0].id, sourceBoardId, memberId]
  );

  const exported = await portabilityService.exportBoard(owner.id, sourceBoardId);
  assert.equal(exported.document.board.lists[0].cards.length, 2);
  assert.equal(exported.document.board.lists[0].cards[1].name, 'Tarjeta archivada');
  assert.equal(exported.document.board.lists[0].cards[1].position, 1);
  assert.equal(exported.contents.includes('private/provider/key'), false);
  assert.equal(exported.document.board.lists[0].cards[0].attachments.length, 2);

  const preview = await portabilityService.previewImport(
    owner.id,
    owner.workspace_id,
    exported.contents,
    { fileName: 'portabilidad.json', mimeType: 'application/json' }
  );
  assert.equal(preview.counts.cards, 2);
  assert.equal(preview.counts.nonPortableFiles, 1);
  assert.equal(preview.counts.membersUnresolved, 1);
  assert.equal(preview.warnings.length >= 2, true);

  const imported = await portabilityService.importBoard(
    owner.id,
    owner.workspace_id,
    exported.contents,
    preview.previewToken,
    { fileName: 'portabilidad.json', mimeType: 'application/json' }
  );
  assert.notEqual(imported.board.id, sourceBoardId);
  assert.equal(imported.board.visibility, 'private');
  assert.equal(imported.counts.cards, 2);
  assert.equal(imported.counts.externalLinks, 1);
  assert.equal(imported.counts.privateFilesSkipped, 1);

  const successAudit = await pool.query(
    `SELECT COUNT(*)::int AS count FROM board_portability_events
     WHERE actor_id = $1 AND result_board_id = $2 AND operation = 'import' AND status = 'succeeded'`,
    [owner.id, imported.board.id]
  );
  assert.equal(successAudit.rows[0].count, 1);

  const importedData = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM attachments WHERE board_id = $1 AND kind = 'file') AS files,
       (SELECT COUNT(*)::int FROM attachments WHERE board_id = $1 AND kind = 'external_link') AS links,
       (SELECT COUNT(*)::int FROM comments WHERE board_id = $1 AND source_author_email = 'external@example.test') AS attributed_comments,
       (SELECT COUNT(*)::int FROM board_members WHERE board_id = $1 AND role IN ('owner', 'member')) AS safe_members,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND deleted_at IS NOT NULL) AS archived_cards`,
    [imported.board.id]
  );
  assert.deepEqual(importedData.rows[0], {
    files: 0,
    links: 1,
    attributed_comments: 1,
    safe_members: 2,
    archived_cards: 1
  });

  const secondExport = await portabilityService.exportBoard(owner.id, imported.board.id);
  assert.equal(secondExport.document.board.settings.backgroundType, 'gradient');
  assert.equal(secondExport.document.board.settings.lastView, 'map');
  const roundTripCard = secondExport.document.board.lists[0].cards[0];
  assert.equal(roundTripCard.name, 'Entrega portátil');
  assert.equal(roundTripCard.location.addressText, 'Plaza Grande, Quito');
  assert.equal(roundTripCard.checklists[0].items[0].completed, true);
  assert.equal(roundTripCard.attachments[0].kind, 'externalLink');
  assert.equal(roundTripCard.comments[0].createdAt, '2026-09-10T10:00:00.000Z');

  const externalContents = fs.readFileSync(
    path.join(__dirname, 'fixtures', 'kanban-import-v1.1.json'),
    'utf8'
  );
  const externalPreview = await portabilityService.previewImport(
    owner.id,
    owner.workspace_id,
    externalContents,
    { fileName: 'proyecto-externo.json', mimeType: 'application/json' }
  );
  assert.equal(externalPreview.canImport, true);
  assert.equal(externalPreview.counts.cards, 58);
  assert.equal(externalPreview.counts.checklists, 109);
  const externalImport = await portabilityService.importBoard(
    owner.id,
    owner.workspace_id,
    externalContents,
    externalPreview.previewToken,
    { fileName: 'proyecto-externo.json', mimeType: 'application/json' }
  );
  assert.equal(externalImport.counts.projectParticipants, 5);
  assert.equal(externalImport.counts.projectAssignments, 200);
  const externalData = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1) AS cards,
       (SELECT COUNT(*)::int FROM checklists WHERE board_id = $1) AS checklists,
       (SELECT COUNT(*)::int FROM project_participants WHERE board_id = $1) AS participants,
       (SELECT COUNT(*)::int FROM project_participants WHERE board_id = $1 AND linked_user_id IS NOT NULL) AS linked_participants,
       (SELECT COUNT(*)::int FROM card_project_participants WHERE board_id = $1) AS assignments,
       (SELECT COUNT(*)::int FROM custom_field_definitions WHERE board_id = $1) AS custom_fields,
       (SELECT COUNT(*)::int FROM custom_field_values WHERE board_id = $1) AS custom_field_values,
       (SELECT COUNT(*)::int FROM project_sprints WHERE board_id = $1) AS sprints,
       (SELECT COUNT(*)::int FROM card_sprints WHERE board_id = $1) AS sprint_links,
       (SELECT COUNT(*)::int FROM card_deliverables WHERE board_id = $1) AS deliverables,
       (SELECT COUNT(*)::int FROM card_dependencies WHERE board_id = $1) AS dependencies,
       (SELECT COUNT(*)::int FROM project_resources WHERE board_id = $1) AS resources,
       (SELECT COUNT(*)::int FROM card_resources WHERE board_id = $1) AS resource_assignments,
       (SELECT COUNT(*)::int FROM card_financials WHERE board_id = $1) AS card_financials,
       (SELECT COUNT(*)::int FROM sprint_financials WHERE board_id = $1) AS sprint_financials,
       (SELECT COUNT(*)::int FROM project_views WHERE board_id = $1) AS project_views,
       (SELECT COUNT(*)::int FROM project_policies WHERE board_id = $1 AND enforcement_enabled = FALSE) AS inactive_policies,
       (SELECT COUNT(*)::int FROM automation_drafts WHERE board_id = $1 AND status = 'draft') AS automation_drafts,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND card_type = 'sprint_control') AS sprint_controls,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND card_type = 'governance_reference') AS governance_references,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND card_type = 'milestone') AS milestones,
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1 AND card_type = 'activity') AS activities,
       (SELECT COUNT(*)::int
        FROM tasks AS task
        JOIN card_deliverables AS deliverable ON deliverable.task_id = task.id
        WHERE task.board_id = $1 AND task.completed_at IS NOT NULL
          AND deliverable.acceptance_status = 'pending_review') AS completed_pending_review,
       (SELECT COUNT(*)::int FROM board_members WHERE board_id = $1) AS members,
       (SELECT COUNT(*)::int FROM board_portability_events
         WHERE result_board_id = $1 AND format_name = 'kanban_import_v1') AS audited_imports`,
    [externalImport.board.id]
  );
  assert.deepEqual(externalData.rows[0], {
    cards: 58,
    checklists: 109,
    participants: 5,
    linked_participants: 0,
    assignments: 200,
    custom_fields: 16,
    custom_field_values: 617,
    sprints: 5,
    sprint_links: 63,
    deliverables: 58,
    dependencies: 63,
    resources: 8,
    resource_assignments: 234,
    card_financials: 53,
    sprint_financials: 1,
    project_views: 8,
    inactive_policies: 2,
    automation_drafts: 4,
    sprint_controls: 5,
    governance_references: 1,
    milestones: 6,
    activities: 46,
    completed_pending_review: 17,
    members: 1,
    audited_imports: 1
  });
  const flexibleContents = fs.readFileSync(
    path.join(__dirname, 'fixtures', 'ai-project-v2.json'),
    'utf8'
  );
  const flexiblePreview = await portabilityService.previewImport(
    owner.id,
    owner.workspace_id,
    flexibleContents,
    { fileName: 'proyecto-ia.json', mimeType: 'application/json' }
  );
  assert.equal(flexiblePreview.formatLabel, 'Proyecto JSON flexible');
  const flexibleImport = await portabilityService.importBoard(
    owner.id,
    owner.workspace_id,
    flexibleContents,
    flexiblePreview.previewToken,
    { fileName: 'proyecto-ia.json', mimeType: 'application/json' }
  );
  const flexibleData = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM tasks WHERE board_id = $1) AS cards,
       (SELECT COUNT(*)::int FROM columns WHERE board_id = $1) AS lists,
       (SELECT COUNT(*)::int FROM project_participants WHERE board_id = $1) AS participants,
       (SELECT COUNT(*)::int FROM project_sprints WHERE board_id = $1) AS sprints,
       (SELECT COUNT(*)::int FROM card_dependencies WHERE board_id = $1) AS dependencies,
       (SELECT source_version FROM board_project_settings WHERE board_id = $1) AS source_version`,
    [flexibleImport.board.id]
  );
  assert.deepEqual(flexibleData.rows[0], {
    cards: 61,
    lists: 7,
    participants: 5,
    sprints: 5,
    dependencies: 77,
    source_version: '2.0'
  });
  const importedProjectTools = await projectToolsService.listTools(
    owner.id,
    externalImport.board.id
  );
  assert.equal(importedProjectTools.views.length, 8);
  assert.equal(importedProjectTools.policies.every((policy) => !policy.enforcement_enabled), true);
  assert.equal(importedProjectTools.automations.every((automation) => automation.status === 'draft'), true);
  const calendarView = importedProjectTools.views.find((view) => view.view_kind === 'calendar');
  const calendarCards = await projectToolsService.listViewCards(
    owner.id,
    externalImport.board.id,
    calendarView.id
  );
  assert.ok(calendarCards.cards.length > 0);
  assert.equal(calendarCards.cards.every((card) => card.start_at || card.due_at), true);
  const dependencyPair = await pool.query(
    `SELECT predecessor_task_id, successor_task_id
     FROM card_dependencies
     WHERE board_id = $1
     ORDER BY predecessor_task_id, successor_task_id
     LIMIT 1`,
    [externalImport.board.id]
  );
  const importedDependencies = await dependenciesService.listDependencies(
    owner.id,
    externalImport.board.id,
    dependencyPair.rows[0].successor_task_id
  );
  assert.equal(importedDependencies.predecessors.some((dependency) => (
    Number(dependency.predecessor_task_id) === Number(dependencyPair.rows[0].predecessor_task_id)
  )), true);
  await assert.rejects(
    dependenciesService.updateDependencies(
      owner.id,
      externalImport.board.id,
      Number(dependencyPair.rows[0].predecessor_task_id),
      [{
        predecessor_task_id: Number(dependencyPair.rows[0].successor_task_id),
        dependency_type: 'finish_to_start'
      }]
    ),
    /crearían un ciclo/
  );
  const importedProject = await pool.query(
    `SELECT settings.project_name, settings.organization, settings.currency,
       settings.timezone, settings.work_days, settings.hours_per_workday::float,
       settings.source_format, settings.source_version,
       manager.source_external_id AS manager_external_id,
       reviewer.source_external_id AS reviewer_external_id
     FROM board_project_settings AS settings
     LEFT JOIN project_participants AS manager
       ON manager.id = settings.project_manager_participant_id
     LEFT JOIN project_participants AS reviewer
       ON reviewer.id = settings.reviewer_participant_id
     WHERE settings.board_id = $1`,
    [externalImport.board.id]
  );
  assert.deepEqual(importedProject.rows[0], {
    project_name: 'Aplicativo web para la gestión de planes de trabajo, actividades y evidencias de docentes de la FISEI',
    organization: 'Universidad Técnica de Ambato – FISEI',
    currency: 'USD',
    timezone: 'America/Guayaquil',
    work_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    hours_per_workday: 8,
    source_format: 'kanban_import_v1',
    source_version: '1.1',
    manager_external_id: 'member_steven',
    reviewer_external_id: 'reviewer_paulo'
  });
  const importedCustomFields = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int
        FROM custom_field_values AS value
        JOIN custom_field_definitions AS field ON field.id = value.field_id
        WHERE value.board_id = $1 AND field.source_external_id = 'cf_wbs') AS wbs_values,
       (SELECT COUNT(*)::int
        FROM custom_field_options AS option
        JOIN custom_field_definitions AS field ON field.id = option.field_id
        WHERE option.board_id = $1 AND field.source_external_id = 'cf_sprint') AS sprint_options,
       (SELECT value.value #>> '{}'
        FROM custom_field_values AS value
        JOIN custom_field_definitions AS field ON field.id = value.field_id
        JOIN tasks AS task ON task.id = value.task_id
        WHERE value.board_id = $1
          AND field.source_external_id = 'cf_wbs'
          AND task.name = 'Referencia de inicio — Caso de Negocio y Acta de Constitución') AS first_wbs,
       (SELECT field.default_value #>> '{}'
        FROM custom_field_definitions AS field
        WHERE field.board_id = $1 AND field.source_external_id = 'cf_acceptance') AS acceptance_default`,
    [externalImport.board.id]
  );
  assert.deepEqual(importedCustomFields.rows[0], {
    wbs_values: 53,
    sprint_options: 5,
    first_wbs: '1.1',
    acceptance_default: 'pending_review'
  });
  const customFieldTarget = await pool.query(
    `SELECT task.id AS task_id, field.id AS field_id
     FROM tasks AS task
     JOIN custom_field_definitions AS field ON field.board_id = task.board_id
     WHERE task.board_id = $1
       AND task.name = 'Referencia de inicio — Caso de Negocio y Acta de Constitución'
       AND field.source_external_id = 'cf_progress'`,
    [externalImport.board.id]
  );
  await customFieldsService.updateCardValues(
    owner.id,
    externalImport.board.id,
    customFieldTarget.rows[0].task_id,
    [{ field_id: Number(customFieldTarget.rows[0].field_id), value: 42 }]
  );
  const updatedCustomFields = await customFieldsService.listCardValues(
    owner.id,
    externalImport.board.id,
    customFieldTarget.rows[0].task_id
  );
  assert.equal(
    updatedCustomFields.fields.find((field) => field.source_external_id === 'cf_progress').value,
    42
  );
  const planningTarget = await pool.query(
    `SELECT id FROM tasks
     WHERE board_id = $1 AND name = 'Documentar interesados, alcance, exclusiones y entregables'`,
    [externalImport.board.id]
  );
  const importedPlanning = await planningService.getCardPlanning(
    owner.id,
    externalImport.board.id,
    planningTarget.rows[0].id
  );
  const reviewer = await pool.query(
    `SELECT id FROM project_participants
     WHERE board_id = $1 AND source_external_id = 'reviewer_paulo'`,
    [externalImport.board.id]
  );
  const reviewedPlanning = await planningService.updateCardPlanning(
    owner.id,
    externalImport.board.id,
    planningTarget.rows[0].id,
    {
      card_type: importedPlanning.card_type,
      sprint_ids: importedPlanning.sprints.map((sprint) => Number(sprint.id)),
      deliverable: {
        title: importedPlanning.deliverable.title,
        is_required: importedPlanning.deliverable.is_required,
        classification: importedPlanning.deliverable.classification,
        counts_as_deliverable: importedPlanning.deliverable.counts_as_deliverable,
        evidence_required: importedPlanning.deliverable.evidence_required,
        acceptance_status: 'accepted',
        reviewer_participant_id: Number(reviewer.rows[0].id),
        reviewed_at: '2026-09-17T12:00:00.000Z',
        review_comments: 'Revisión de integración'
      }
    }
  );
  assert.ok(reviewedPlanning.completed_at);
  assert.equal(reviewedPlanning.deliverable.acceptance_status, 'accepted');

  await pool.query(`
    CREATE FUNCTION test_reject_imported_comment() RETURNS trigger AS $$
    BEGIN
      IF NEW.source_author_email = 'external@example.test' THEN
        RAISE EXCEPTION 'forced import failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);
  await pool.query(`
    CREATE TRIGGER test_reject_imported_comment
    BEFORE INSERT ON comments
    FOR EACH ROW EXECUTE FUNCTION test_reject_imported_comment()
  `);
  const boardCountBefore = await pool.query(
    `SELECT COUNT(*)::int AS count FROM boards
     WHERE workspace_id = $1 AND description = 'Prueba de ida y vuelta'`,
    [owner.workspace_id]
  );
  const rollbackPreview = await portabilityService.previewImport(
    owner.id,
    owner.workspace_id,
    exported.contents,
    { fileName: 'rollback.json', mimeType: 'application/json' }
  );
  await assert.rejects(
    portabilityService.importBoard(
      owner.id,
      owner.workspace_id,
      exported.contents,
      rollbackPreview.previewToken,
      { fileName: 'rollback.json', mimeType: 'application/json' }
    ),
    /forced import failure/
  );
  const boardCountAfter = await pool.query(
    `SELECT COUNT(*)::int AS count FROM boards
     WHERE workspace_id = $1 AND description = 'Prueba de ida y vuelta'`,
    [owner.workspace_id]
  );
  assert.equal(boardCountAfter.rows[0].count, boardCountBefore.rows[0].count);
  const failedAudit = await pool.query(
    `SELECT COUNT(*)::int AS count FROM board_portability_events
     WHERE actor_id = $1 AND operation = 'import' AND status = 'failed' AND file_name = 'rollback.json'`,
    [owner.id]
  );
  assert.equal(failedAudit.rows[0].count, 1);
});
