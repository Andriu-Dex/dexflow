const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createSprintSchema,
  updateCardPlanningSchema
} = require('../src/validators/project-planning.schemas');

test('sprint validation accepts ordered dates and normalized board ids', () => {
  const result = createSprintSchema.parse({
    params: { boardId: '12' },
    body: {
      name: ' Sprint 1 ',
      start_date: '2026-09-01',
      end_date: '2026-09-15',
      report_date: '2026-09-16',
      sprint_type: 'regular',
      report_name: 'Informe',
      status: 'planned'
    }
  });

  assert.equal(result.params.boardId, 12);
  assert.equal(result.body.name, 'Sprint 1');
});

test('sprint validation rejects an end before its start', () => {
  const result = createSprintSchema.safeParse({
    params: { boardId: 12 },
    body: {
      name: 'Sprint 1',
      start_date: '2026-09-15',
      end_date: '2026-09-01',
      report_date: '2026-09-16',
      sprint_type: 'regular',
      report_name: 'Informe',
      status: 'planned'
    }
  });

  assert.equal(result.success, false);
});

test('accepted deliverables require reviewer and review date', () => {
  const result = updateCardPlanningSchema.safeParse({
    params: { boardId: 12, id: 8 },
    body: {
      card_type: 'activity',
      sprint_ids: [41],
      deliverable: {
        title: 'Documento',
        is_required: true,
        classification: 'activity_deliverable',
        counts_as_deliverable: true,
        evidence_required: [],
        acceptance_status: 'accepted',
        reviewer_participant_id: null,
        reviewed_at: null,
        review_comments: null
      }
    }
  });

  assert.equal(result.success, false);
  const paths = result.error.issues.map((issue) => issue.path.join('.'));
  assert.equal(paths.includes('body.deliverable.reviewer_participant_id'), true);
  assert.equal(paths.includes('body.deliverable.reviewed_at'), true);
});

test('completed card state is not accepted as deliverable input', () => {
  const result = updateCardPlanningSchema.safeParse({
    params: { boardId: 12, id: 8 },
    body: {
      card_type: 'milestone',
      sprint_ids: [],
      completed_at: '2026-09-17T00:00:00Z',
      deliverable: null
    }
  });

  assert.equal(result.success, false);
});
