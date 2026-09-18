const { z } = require('zod');

const taskParams = z.object({
  boardId: z.coerce.number().int().positive('El tablero no es válido'),
  id: z.coerce.number().int().positive('La tarjeta no es válida')
});

const dependencySchema = z.object({
  predecessor_task_id: z.coerce.number().int().positive('La tarjeta predecesora no es válida'),
  dependency_type: z.literal('finish_to_start')
}).strict();

const updateDependenciesBody = z.object({
  dependencies: z.array(dependencySchema).max(100, 'Una tarjeta admite hasta 100 dependencias')
    .refine(
      (dependencies) => new Set(dependencies.map((dependency) => dependency.predecessor_task_id)).size
        === dependencies.length,
      'Las dependencias no pueden repetirse'
    )
}).strict();

module.exports = {
  listDependenciesSchema: z.object({ params: taskParams }),
  updateDependenciesSchema: z.object({ params: taskParams, body: updateDependenciesBody })
};
