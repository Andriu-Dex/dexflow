const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const projectsRepository = require('../src/repositories/projects.repository');
const projectsService = require('../src/services/projects.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function allowBoard(context, role = 'owner') {
  replaceMethod(context, boardsRepository, 'findAccess', async (userId, boardId) => ({
    id: boardId,
    owner_id: role === 'owner' ? userId : 1,
    role,
    is_archived: false
  }));
}

function createTransaction(context) {
  const statements = [];
  const client = {
    async query(statement) {
      statements.push(statement);
      return { rows: [], rowCount: 0 };
    },
    release() {
      statements.push('RELEASE');
    }
  };
  replaceMethod(context, pool, 'connect', async () => client);
  return { client, statements };
}

function projectSettings(overrides = {}) {
  return {
    project_name: 'Proyecto académico',
    organization: 'Universidad',
    course: null,
    group_name: null,
    methodology: 'Scrum',
    project_start: '2026-09-01',
    project_end: '2026-11-30',
    currency: 'USD',
    timezone: 'America/Guayaquil',
    work_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    hours_per_workday: 8,
    weekends_non_working: true,
    status_snapshot_date: null,
    status_snapshot_purpose: null,
    project_manager_participant_id: 21,
    reviewer_participant_id: 22,
    ...overrides
  };
}

test('project profile is readable by viewers and reports read-only access', async (context) => {
  allowBoard(context, 'viewer');
  const settings = projectSettings();
  replaceMethod(context, projectsRepository, 'getSettings', async () => settings);

  const result = await projectsService.getProject(7, 12);

  assert.deepEqual(result, { settings, can_edit: false });
});

test('project participant listing is readable by viewers and paginated', async (context) => {
  allowBoard(context, 'viewer');
  let repositoryInput;
  replaceMethod(context, projectsRepository, 'listParticipants', async (...input) => {
    repositoryInput = input;
    return [{ id: '21' }, { id: '22' }, { id: '23' }];
  });

  const result = await projectsService.listParticipants(7, 12, { limit: 2, offset: 4 });

  assert.deepEqual(repositoryInput, [12, 3, 4]);
  assert.deepEqual(result, {
    items: [{ id: '21' }, { id: '22' }],
    pagination: { limit: 2, offset: 4, has_more: true }
  });
});

test('owner updates project settings and records only changed field names', async (context) => {
  allowBoard(context);
  const { client, statements } = createTransaction(context);
  const previous = projectSettings({ methodology: 'Kanban' });
  const requested = projectSettings();
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => ['21', '22']);
  replaceMethod(context, projectsRepository, 'getSettings', async (boardId, database) => {
    assert.equal(boardId, 12);
    assert.equal(database, client);
    return previous;
  });
  replaceMethod(context, projectsRepository, 'upsertSettings', async (boardId, userId, settings, database) => {
    assert.deepEqual([boardId, userId, settings, database], [12, 7, requested, client]);
    return requested;
  });
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input, database) => {
    activity = input;
    assert.equal(database, client);
  });

  const result = await projectsService.updateProject(7, 12, requested);

  assert.equal(result, requested);
  assert.deepEqual(activity, {
    boardId: 12,
    actorId: 7,
    action: 'project.settings_updated',
    metadata: { changed_fields: ['methodology'] }
  });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('project update rejects participants that do not belong to the board', async (context) => {
  allowBoard(context);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => ['21']);
  let connected = false;
  replaceMethod(context, pool, 'connect', async () => {
    connected = true;
  });

  await assert.rejects(
    projectsService.updateProject(7, 12, projectSettings()),
    (error) => error.statusCode === 400 && /no pertenece/.test(error.message)
  );
  assert.equal(connected, false);
});

test('viewer cannot update project settings', async (context) => {
  allowBoard(context, 'viewer');
  let participantsChecked = false;
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => {
    participantsChecked = true;
  });

  await assert.rejects(
    projectsService.updateProject(7, 12, projectSettings()),
    (error) => error.statusCode === 403
  );
  assert.equal(participantsChecked, false);
});

test('project update rolls back when activity storage fails', async (context) => {
  allowBoard(context);
  const { statements } = createTransaction(context);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => []);
  replaceMethod(context, projectsRepository, 'getSettings', async () => null);
  replaceMethod(context, projectsRepository, 'upsertSettings', async () => projectSettings({
    project_manager_participant_id: null,
    reviewer_participant_id: null
  }));
  replaceMethod(context, activitiesRepository, 'create', async () => {
    throw new Error('Activity storage unavailable');
  });

  await assert.rejects(
    projectsService.updateProject(7, 12, projectSettings({
      project_manager_participant_id: null,
      reviewer_participant_id: null
    })),
    /Activity storage unavailable/
  );
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});
