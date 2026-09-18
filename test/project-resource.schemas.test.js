const test = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../src/validators/project-resource.schemas');

test('resource schemas normalize ids and reject duplicate card assignments', () => {
  const parsed = schemas.createResourceSchema.parse({
    params: { boardId: '12' },
    body: { name: ' PostgreSQL ', resource_type: 'software', cost_model: null, is_critical: true }
  });
  assert.equal(parsed.params.boardId, 12);
  assert.equal(parsed.body.name, 'PostgreSQL');
  assert.equal(schemas.updateCardResourcesSchema.safeParse({
    params: { boardId: 12, id: 8 }, body: { resource_ids: [4, 4] }
  }).success, false);
});
