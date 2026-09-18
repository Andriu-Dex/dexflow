const test = require('node:test');
const assert = require('node:assert/strict');

const { updateProjectSchema } = require('../src/validators/project.schemas');

function validRequest(overrides = {}) {
  return {
    params: { boardId: '12' },
    body: {
      project_name: 'Proyecto académico',
      organization: null,
      course: null,
      group_name: null,
      methodology: 'Scrum',
      project_start: '2026-09-01',
      project_end: '2026-11-30',
      currency: 'usd',
      timezone: 'America/Guayaquil',
      work_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      hours_per_workday: '8',
      weekends_non_working: true,
      status_snapshot_date: null,
      status_snapshot_purpose: null,
      project_manager_participant_id: '21',
      reviewer_participant_id: null,
      ...overrides
    }
  };
}

test('project settings validation normalizes identifiers, currency and hours', () => {
  const result = updateProjectSchema.parse(validRequest());

  assert.equal(result.params.boardId, 12);
  assert.equal(result.body.currency, 'USD');
  assert.equal(result.body.hours_per_workday, 8);
  assert.equal(result.body.project_manager_participant_id, 21);
});

test('project settings validation rejects invalid dates, timezones and duplicate workdays', () => {
  const result = updateProjectSchema.safeParse(validRequest({
    project_start: '2026-12-01',
    project_end: '2026-11-30',
    timezone: 'Mars/Olympus',
    work_days: ['monday', 'monday']
  }));

  assert.equal(result.success, false);
  const paths = result.error.issues.map((issue) => issue.path.join('.'));
  assert.equal(paths.includes('body.project_end'), true);
  assert.equal(paths.includes('body.timezone'), true);
  assert.equal(paths.includes('body.work_days'), true);
});
