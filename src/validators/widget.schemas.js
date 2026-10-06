const { z } = require('zod');

const widgetSchema = z.object({ body: z.object({
  images: z.array(z.string().url().max(2048).refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com' && !url.username && !url.password;
  }, 'Selecciona imágenes subidas al almacenamiento de DexFlow.')).max(500, 'Puedes guardar hasta 500 imágenes.'),
  effect: z.enum(['bounce', 'fall', 'spin', 'slide']),
  duration: z.number().min(0.8).max(3).multipleOf(0.1),
  intensity: z.number().int().min(1).max(5)
}).strict() });

module.exports = { widgetSchema };
