const { z } = require('zod');

const fieldTypes = [
  'text', 'number', 'date', 'select', 'multi_select', 'currency', 'member', 'members'
];
const boardParams = z.object({
  boardId: z.coerce.number().int().positive('El tablero no es válido')
});
const fieldParams = boardParams.extend({
  fieldId: z.coerce.number().int().positive('El campo personalizado no es válido')
});
const taskParams = boardParams.extend({
  id: z.coerce.number().int().positive('La tarjeta no es válida')
});

const definitionBody = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del campo').max(255),
  field_type: z.enum(fieldTypes),
  is_required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(255)).max(100).default([])
    .refine((options) => new Set(options.map((option) => option.toLocaleLowerCase('es'))).size === options.length, {
      message: 'Las opciones no pueden repetirse'
    }).transform((options) => options.map((option) => ({ value: option, label: option }))),
  min_value: z.number().finite().nullable().default(null),
  max_value: z.number().finite().nullable().default(null)
}).strict().superRefine((definition, context) => {
  const supportsOptions = ['select', 'multi_select'].includes(definition.field_type);
  if (supportsOptions && definition.options.length === 0) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Agrega al menos una opción' });
  }
  if (!supportsOptions && definition.options.length > 0) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Este tipo de campo no admite opciones' });
  }
  if (!['number', 'currency'].includes(definition.field_type)
      && (definition.min_value !== null || definition.max_value !== null)) {
    context.addIssue({ code: 'custom', path: ['min_value'], message: 'Este tipo de campo no admite límites numéricos' });
  }
  if (definition.min_value !== null && definition.max_value !== null
      && definition.min_value > definition.max_value) {
    context.addIssue({ code: 'custom', path: ['max_value'], message: 'El máximo debe ser mayor o igual al mínimo' });
  }
});

const createDefinitionSchema = z.object({ params: boardParams, body: definitionBody });
const updateDefinitionSchema = z.object({ params: fieldParams, body: definitionBody });
const listDefinitionsSchema = z.object({ params: boardParams });
const deleteDefinitionSchema = z.object({ params: fieldParams });
const listCardValuesSchema = z.object({ params: taskParams });
const updateCardValuesSchema = z.object({
  params: taskParams,
  body: z.object({
    values: z.array(z.object({
      field_id: z.coerce.number().int().positive(),
      value: z.unknown().nullable()
    }).strict()).max(100).refine(
      (values) => new Set(values.map((entry) => entry.field_id)).size === values.length,
      'No puedes enviar el mismo campo más de una vez'
    )
  }).strict()
});

module.exports = {
  createDefinitionSchema,
  updateDefinitionSchema,
  listDefinitionsSchema,
  deleteDefinitionSchema,
  listCardValuesSchema,
  updateCardValuesSchema
};
