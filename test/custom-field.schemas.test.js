const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createDefinitionSchema,
  updateCardValuesSchema
} = require('../src/validators/custom-field.schemas');

test('custom field definition validation normalizes options', () => {
  const result = createDefinitionSchema.parse({
    params: { boardId: '12' },
    body: {
      name: ' Estado externo ',
      field_type: 'select',
      is_required: true,
      options: ['Pendiente', 'Finalizado'],
      min_value: null,
      max_value: null
    }
  });

  assert.equal(result.params.boardId, 12);
  assert.equal(result.body.name, 'Estado externo');
  assert.deepEqual(result.body.options, [
    { value: 'Pendiente', label: 'Pendiente' },
    { value: 'Finalizado', label: 'Finalizado' }
  ]);
});

test('custom field definitions reject invalid options and numeric limits', () => {
  assert.equal(createDefinitionSchema.safeParse({
    params: { boardId: 12 },
    body: {
      name: 'Número',
      field_type: 'number',
      is_required: false,
      options: ['No permitida'],
      min_value: 10,
      max_value: 5
    }
  }).success, false);
});

test('card custom field payload rejects duplicate fields', () => {
  const result = updateCardValuesSchema.safeParse({
    params: { boardId: '12', id: '8' },
    body: {
      values: [
        { field_id: 31, value: 'a' },
        { field_id: 31, value: 'b' }
      ]
    }
  });

  assert.equal(result.success, false);
});
