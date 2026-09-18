const test = require('node:test');
const assert = require('node:assert/strict');

const schemas = require('../src/validators/card-dependency.schemas');

test('dependency payload normalizes ids and accepts finish-to-start relationships', () => {
  const parsed = schemas.updateDependenciesSchema.parse({
    params: { boardId: '12', id: '8' },
    body: {
      dependencies: [{ predecessor_task_id: '7', dependency_type: 'finish_to_start' }]
    }
  });

  assert.deepEqual(parsed, {
    params: { boardId: 12, id: 8 },
    body: {
      dependencies: [{ predecessor_task_id: 7, dependency_type: 'finish_to_start' }]
    }
  });
});

test('dependency payload rejects duplicate predecessors and unsupported relationships', () => {
  assert.equal(schemas.updateDependenciesSchema.safeParse({
    params: { boardId: 12, id: 8 },
    body: {
      dependencies: [
        { predecessor_task_id: 7, dependency_type: 'finish_to_start' },
        { predecessor_task_id: 7, dependency_type: 'finish_to_start' }
      ]
    }
  }).success, false);
  assert.equal(schemas.updateDependenciesSchema.safeParse({
    params: { boardId: 12, id: 8 },
    body: {
      dependencies: [{ predecessor_task_id: 7, dependency_type: 'start_to_start' }]
    }
  }).success, false);
});
