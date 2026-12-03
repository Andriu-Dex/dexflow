const { z } = require('zod');

const colorSchema = z.string().regex(
  /^#[0-9a-fA-F]{6}$/,
  'El color debe usar el formato hexadecimal #RRGGBB'
);

const settingsSchema = z.object({
  body: z.object({
    background_type: z.enum(['default', 'color', 'gradient', 'image']),
    background_value: z.string().max(2000).nullable().optional(),
    background_opacity: z.number().int().min(0).max(100),
    background_x: z.number().int().min(0).max(100).optional(),
    background_y: z.number().int().min(0).max(100).optional(),
    background_zoom: z.number().int().min(100).max(300).optional(),
    custom_image_url: z.string().url('La URL de la imagen no es válida').max(2048).nullable().optional(),
    color_rules_enabled: z.boolean(),
    last_view: z.enum(['table', 'kanban', 'map']).optional().default('table')
  })
});

const colorRulesSchema = z.object({
  body: z.object({
    rules: z.array(z.object({
      target: z.string().trim().min(1).max(20),
      column_name: z.string().trim().min(1).max(50),
      value_text: z.string().trim().min(1).max(100),
      color: colorSchema
    })).max(50, 'No puedes guardar más de 50 reglas de color')
  })
});

module.exports = {
  settingsSchema,
  colorRulesSchema
};
