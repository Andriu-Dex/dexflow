const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const boardsRepository = require('../src/repositories/boards.repository');
const planningRepository = require('../src/repositories/project-planning.repository');
const projectsRepository = require('../src/repositories/projects.repository');
const planningService = require('../src/services/project-planning.service');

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

function sprint(overrides = {}) {
  return {
    name: 'Sprint 1',
    start_date: '2026-09-01',
    end_date: '2026-09-15',
    report_date: '2026-09-16',
    sprint_type: 'regular',
    report_name: 'Informe de avance',
    status: 'planned',
    ...overrides
  };
}

function planning(overrides = {}) {
  return {
    card_type: 'activity',
    sprint_ids: [41],
    deliverable: {
      title: 'Documento técnico',
      is_required: true,
      classification: 'activity_deliverable',
      counts_as_deliverable: true,
      evidence_required: ['PDF firmado'],
      acceptance_status: 'pending_review',
      reviewer_participant_id: 51,
      reviewed_at: null,
      review_comments: null
    },
    ...overrides
  };
}

test('viewers can read sprints and card planning without edit access', async (context) => {
  allowBoard(context, 'viewer');
  replaceMethod(context, planningRepository, 'listSprints', async () => [{ id: '41' }]);
  replaceMethod(context, planningRepository, 'findTaskPlanning', async () => ({
    task_id: 8,
    card_type: 'milestone',
    completed_at: '2026-09-10T00:00:00Z',
    sprints: [],
    deliverable: { acceptance_status: 'pending_review' }
  }));

  const sprints = await planningService.listSprints(7, 12);
  const card = await planningService.getCardPlanning(7, 12, 8);

  assert.equal(sprints.can_manage, false);
  assert.equal(card.can_edit, false);
  assert.ok(card.completed_at);
  assert.equal(card.deliverable.acceptance_status, 'pending_review');
});

test('owner creates a sprint transactionally with an activity', async (context) => {
  allowBoard(context);
  const { client, statements } = createTransaction(context);
  replaceMethod(context, planningRepository, 'lockBoard', async (boardId, database) => {
    assert.deepEqual([boardId, database], [12, client]);
  });
  replaceMethod(context, planningRepository, 'getNextSprintPosition', async () => 2);
  replaceMethod(context, planningRepository, 'createSprint', async () => ({ id: 41 }));
  replaceMethod(context, planningRepository, 'findSprint', async () => ({ id: 41, ...sprint() }));
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input) => {
    activity = input;
  });

  const result = await planningService.createSprint(7, 12, sprint());

  assert.equal(result.id, 41);
  assert.deepEqual(activity, {
    boardId: 12,
    actorId: 7,
    action: 'sprint.created',
    metadata: { sprint_id: 41 }
  });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('linked sprints cannot be deleted', async (context) => {
  allowBoard(context);
  const { statements } = createTransaction(context);
  replaceMethod(context, planningRepository, 'findSprint', async () => ({ id: 41 }));
  replaceMethod(context, planningRepository, 'countSprintCards', async () => 3);

  await assert.rejects(
    planningService.deleteSprint(7, 12, 41),
    (error) => error.statusCode === 409
  );
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('member updates planning while completion and acceptance remain independent', async (context) => {
  allowBoard(context, 'member');
  const { client, statements } = createTransaction(context);
  const input = planning();
  replaceMethod(context, planningRepository, 'findSprintIds', async () => ['41']);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => ['51']);
  replaceMethod(context, planningRepository, 'findTaskPlanning', async (...args) => {
    if (args[3] === true) {
      return {
        task_id: 8,
        card_type: 'activity',
        completed_at: '2026-09-10T00:00:00Z',
        sprints: [],
        deliverable: null
      };
    }
    return {
      task_id: 8,
      card_type: 'activity',
      completed_at: '2026-09-10T00:00:00Z',
      sprints: [{ id: 41 }],
      deliverable: input.deliverable
    };
  });
  const calls = [];
  replaceMethod(context, planningRepository, 'updateCardType', async (...args) => calls.push(['type', ...args]));
  replaceMethod(context, planningRepository, 'replaceCardSprints', async (...args) => calls.push(['sprints', ...args]));
  replaceMethod(context, planningRepository, 'upsertDeliverable', async (...args) => calls.push(['deliverable', ...args]));
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (inputActivity) => {
    activity = inputActivity;
  });

  const result = await planningService.updateCardPlanning(7, 12, 8, input);

  assert.equal(result.completed_at, '2026-09-10T00:00:00Z');
  assert.equal(result.deliverable.acceptance_status, 'pending_review');
  assert.deepEqual(calls[0].slice(0, 4), ['type', 12, 8, 'activity']);
  assert.deepEqual(calls[1].slice(0, 4), ['sprints', 12, 8, [41]]);
  assert.equal(calls[2][3], 7);
  assert.deepEqual(activity.metadata.changed_fields, ['sprint_ids', 'deliverable']);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
  assert.equal(calls.every((call) => call.at(-1) === client), true);
});

test('planning update rejects foreign sprints and reviewers before writing', async (context) => {
  allowBoard(context, 'member');
  replaceMethod(context, planningRepository, 'findSprintIds', async () => []);
  let connected = false;
  replaceMethod(context, pool, 'connect', async () => {
    connected = true;
  });

  await assert.rejects(
    planningService.updateCardPlanning(7, 12, 8, planning()),
    /no pertenece al tablero/
  );
  assert.equal(connected, false);

  replaceMethod(context, planningRepository, 'findSprintIds', async () => ['41']);
  replaceMethod(context, projectsRepository, 'findParticipantIds', async () => []);
  await assert.rejects(
    planningService.updateCardPlanning(7, 12, 8, planning()),
    /no pertenece al proyecto/
  );
  assert.equal(connected, false);
});

test('viewer cannot update card planning', async (context) => {
  allowBoard(context, 'viewer');
  let sprintsChecked = false;
  replaceMethod(context, planningRepository, 'findSprintIds', async () => {
    sprintsChecked = true;
  });

  await assert.rejects(
    planningService.updateCardPlanning(7, 12, 8, planning()),
    (error) => error.statusCode === 403
  );
  assert.equal(sprintsChecked, false);
});
