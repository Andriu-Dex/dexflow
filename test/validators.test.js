const test = require('node:test');
const assert = require('node:assert/strict');
const { idParamSchema, columnSchema } = require('../src/validators/catalog.schemas');
const { reorderTaskSchema } = require('../src/validators/task.schemas');
const boardSchemas = require('../src/validators/board.schemas');

test('idParamSchema converts route ids to positive integers', () => {
  const result = idParamSchema.parse({ params: { id: '42' } });
  assert.equal(result.params.id, 42);
});

test('reorderTaskSchema rejects negative positions', () => {
  assert.throws(() => reorderTaskSchema.parse({
    body: { column_id: 1, position_order: -1 }
  }));
});

test('columnSchema only accepts safe hexadecimal colors', () => {
  assert.doesNotThrow(() => columnSchema.parse({
    body: { name: 'Pendiente', color: '#12aBcF' }
  }));
  assert.throws(() => columnSchema.parse({
    body: { name: 'Pendiente', color: 'red; background:url(javascript:alert(1))' }
  }));
});

test('board schemas coerce ids and apply safe pagination defaults', () => {
  assert.deepEqual(
    boardSchemas.boardIdParamSchema.parse({ params: { boardId: '12' } }).params,
    { boardId: 12 }
  );
  assert.deepEqual(
    boardSchemas.listBoardsSchema.parse({ query: {} }).query,
    { limit: 50, offset: 0 }
  );
});

test('board creation accepts only supported visibility values', () => {
  const result = boardSchemas.createBoardSchema.safeParse({
    body: {
      workspace_id: 2,
      name: 'Proyecto',
      visibility: 'secret'
    }
  });
  assert.equal(result.success, false);
});
