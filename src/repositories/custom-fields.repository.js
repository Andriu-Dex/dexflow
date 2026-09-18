const pool = require('../config/database');

function attachOptions(definitions, options) {
  const optionsByField = new Map();
  options.forEach((option) => {
    const fieldOptions = optionsByField.get(String(option.field_id)) || [];
    fieldOptions.push(option);
    optionsByField.set(String(option.field_id), fieldOptions);
  });
  return definitions.map((definition) => ({
    ...definition,
    options: optionsByField.get(String(definition.id)) || []
  }));
}

async function listDefinitions(boardId, database = pool) {
  const [definitionsResult, optionsResult] = await Promise.all([
    database.query(
      `SELECT id, board_id, source_external_id, name, field_type, is_required, default_value,
         min_value::float, max_value::float, position_order, created_at, updated_at
       FROM custom_field_definitions
       WHERE board_id = $1
       ORDER BY position_order, id`,
      [boardId]
    ),
    database.query(
      `SELECT option.id, option.field_id, option.option_value, option.label,
         option.position_order
       FROM custom_field_options AS option
       JOIN custom_field_definitions AS field ON field.id = option.field_id
       WHERE field.board_id = $1
       ORDER BY option.field_id, option.position_order, option.id`,
      [boardId]
    )
  ]);
  return attachOptions(definitionsResult.rows, optionsResult.rows);
}

async function findDefinition(boardId, fieldId, database = pool) {
  const definitions = await findDefinitions(boardId, [fieldId], database);
  return definitions[0] || null;
}

async function findDefinitions(boardId, fieldIds, database = pool) {
  if (fieldIds.length === 0) return [];
  const result = await database.query(
    `SELECT id, board_id, source_external_id, name, field_type, is_required, default_value,
       min_value::float, max_value::float, position_order
     FROM custom_field_definitions
     WHERE board_id = $1 AND id = ANY($2::bigint[])
     ORDER BY position_order, id`,
    [boardId, fieldIds]
  );
  const optionsResult = await database.query(
    `SELECT id, field_id, option_value, label, position_order
     FROM custom_field_options
     WHERE field_id = ANY($1::bigint[])
     ORDER BY field_id, position_order, id`,
    [fieldIds]
  );
  return attachOptions(result.rows, optionsResult.rows);
}

async function getNextPosition(boardId, database = pool) {
  const result = await database.query(
    `SELECT COALESCE(MAX(position_order), -1) + 1 AS position
     FROM custom_field_definitions WHERE board_id = $1`,
    [boardId]
  );
  return Number(result.rows[0].position);
}

async function lockBoard(boardId, database = pool) {
  await database.query('SELECT id FROM boards WHERE id = $1 FOR UPDATE', [boardId]);
}

async function createDefinition(boardId, userId, input, position, database = pool) {
  const result = await database.query(
    `INSERT INTO custom_field_definitions (
       board_id, name, field_type, is_required, min_value, max_value,
       position_order, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      boardId,
      input.name,
      input.field_type,
      input.is_required,
      input.min_value,
      input.max_value,
      position,
      userId
    ]
  );
  return result.rows[0];
}

async function updateDefinition(boardId, fieldId, input, database = pool) {
  const result = await database.query(
    `UPDATE custom_field_definitions SET
       name = $3,
       is_required = $4,
       min_value = $5,
       max_value = $6,
       updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND id = $2
     RETURNING id`,
    [boardId, fieldId, input.name, input.is_required, input.min_value, input.max_value]
  );
  return result.rows[0] || null;
}

async function replaceOptions(boardId, fieldId, options, database = pool) {
  await database.query(
    'DELETE FROM custom_field_options WHERE board_id = $1 AND field_id = $2',
    [boardId, fieldId]
  );
  for (const [position, option] of options.entries()) {
    await database.query(
      `INSERT INTO custom_field_options (
         board_id, field_id, option_value, label, position_order
       ) VALUES ($1, $2, $3, $3, $4)`,
      [boardId, fieldId, option.value, position]
    );
  }
}

async function countValuesUsingOptions(boardId, fieldId, optionValues, database = pool) {
  if (optionValues.length === 0) return 0;
  const result = await database.query(
    `SELECT COUNT(*)::int AS count
     FROM custom_field_values
     WHERE board_id = $1 AND field_id = $2
       AND (
         (jsonb_typeof(value) = 'string' AND value #>> '{}' = ANY($3::text[]))
         OR (jsonb_typeof(value) = 'array' AND value ?| $3::text[])
       )`,
    [boardId, fieldId, optionValues]
  );
  return result.rows[0].count;
}

async function deleteDefinition(boardId, fieldId, database = pool) {
  const result = await database.query(
    'DELETE FROM custom_field_definitions WHERE board_id = $1 AND id = $2 RETURNING id',
    [boardId, fieldId]
  );
  return result.rows[0] || null;
}

async function findTask(boardId, taskId, database = pool) {
  const result = await database.query(
    `SELECT id FROM tasks
     WHERE board_id = $1 AND id = $2 AND deleted_at IS NULL`,
    [boardId, taskId]
  );
  return result.rows[0] || null;
}

async function listCardValues(boardId, taskId, database = pool) {
  const definitions = await listDefinitions(boardId, database);
  const result = await database.query(
    `SELECT field_id, value, updated_at
     FROM custom_field_values
     WHERE board_id = $1 AND task_id = $2`,
    [boardId, taskId]
  );
  const valuesByField = new Map(result.rows.map((row) => [String(row.field_id), row]));
  return definitions.map((definition) => ({
    ...definition,
    value: valuesByField.get(String(definition.id))?.value ?? definition.default_value ?? null,
    uses_default: !valuesByField.has(String(definition.id)) && definition.default_value !== null,
    value_updated_at: valuesByField.get(String(definition.id))?.updated_at ?? null
  }));
}

async function upsertValue(boardId, taskId, fieldId, value, userId, database = pool) {
  await database.query(
    `INSERT INTO custom_field_values (board_id, task_id, field_id, value, updated_by)
     VALUES ($1, $2, $3, $4::jsonb, $5)
     ON CONFLICT (task_id, field_id) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_at = CURRENT_TIMESTAMP`,
    [boardId, taskId, fieldId, JSON.stringify(value), userId]
  );
}

async function deleteValue(boardId, taskId, fieldId, database = pool) {
  await database.query(
    `DELETE FROM custom_field_values
     WHERE board_id = $1 AND task_id = $2 AND field_id = $3`,
    [boardId, taskId, fieldId]
  );
}

module.exports = {
  listDefinitions,
  findDefinition,
  findDefinitions,
  lockBoard,
  getNextPosition,
  createDefinition,
  updateDefinition,
  replaceOptions,
  countValuesUsingOptions,
  deleteDefinition,
  findTask,
  listCardValues,
  upsertValue,
  deleteValue
};
