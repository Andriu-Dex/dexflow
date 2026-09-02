const test = require('node:test');
const assert = require('node:assert/strict');
const { idParamSchema, columnSchema } = require('../src/validators/catalog.schemas');
const { reorderTaskSchema } = require('../src/validators/task.schemas');
const boardSchemas = require('../src/validators/board.schemas');
const settingsSchemas = require('../src/validators/settings.schemas');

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

test('board duplication validates its name and card-copy option', () => {
  assert.deepEqual(boardSchemas.duplicateBoardSchema.parse({
    body: { name: 'Proyecto (copia)' }
  }).body, {
    name: 'Proyecto (copia)',
    include_cards: true
  });
  assert.throws(() => boardSchemas.duplicateBoardSchema.parse({
    body: { name: '  ', include_cards: true }
  }));
});

test('settings schemas bound opacity, URLs and the number of color rules', () => {
  assert.doesNotThrow(() => settingsSchemas.settingsSchema.parse({
    body: {
      background_type: 'image',
      background_value: 'https://example.com/background.png',
      background_opacity: 85,
      custom_image_url: 'https://example.com/background.png',
      color_rules_enabled: true,
      last_view: 'kanban'
    }
  }));
  assert.throws(() => settingsSchemas.settingsSchema.parse({
    body: {
      background_type: 'image',
      background_opacity: 101,
      custom_image_url: 'javascript:alert(1)',
      color_rules_enabled: true
    }
  }));
  assert.throws(() => settingsSchemas.colorRulesSchema.parse({
    body: {
      rules: Array.from({ length: 51 }, () => ({
        target: 'subject',
        column_name: 'Materia',
        value_text: 'Diseño',
        color: '#123456'
      }))
    }
  }));
});
