const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const activitiesRepository = require('../src/repositories/activities.repository');

test('activity persistence stores structured metadata without invitation secrets', async () => {
  let statement;
  let parameters;
  const database = {
    async query(sql, values) {
      statement = sql;
      parameters = values;
      return { rows: [{ id: 1, task_id: values[4], action: values[5], metadata: JSON.parse(values[6]) }] };
    }
  };

  const activity = await activitiesRepository.create({
    boardId: 12,
    actorId: 7,
    targetUserId: 9,
    invitationId: 31,
    action: 'member.role_changed',
    metadata: { previous_role: 'viewer', new_role: 'member' }
  }, database);

  assert.match(statement, /INSERT INTO board_activities/);
  assert.deepEqual(parameters, [
    12,
    7,
    9,
    31,
    null,
    'member.role_changed',
    '{"previous_role":"viewer","new_role":"member"}'
  ]);
  assert.deepEqual(activity.metadata, { previous_role: 'viewer', new_role: 'member' });
  assert.equal(parameters.some((value) => String(value).includes('token')), false);
});
