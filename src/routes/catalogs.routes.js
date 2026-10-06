const { Router } = require('express');
const catalogsController = require('../controllers/catalogs.controller');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const schemas = require('../validators/catalog.schemas');
const captureBoardContext = require('../middlewares/board-context.middleware');
const { z } = require('zod');

const router = Router({ mergeParams: true });

// All catalog routes require authentication
router.use(authenticate);
router.use(validate(schemas.boardContextSchema));
router.use(captureBoardContext);

// Subjects
router.get('/subject-settings', catalogsController.getSubjectSettings);
router.put('/subject-settings', validate(z.object({ body: z.object({ label: z.string().trim().min(1, 'Escribe un nombre para el campo.').max(50) }).strict() })), catalogsController.saveSubjectSettings);
router.get('/subjects', catalogsController.getAllSubjects);

router.post(
  '/subjects', 
  validate(schemas.subjectSchema), 
  catalogsController.createSubject
);

router.put(
  '/subjects/:id', 
  validate(schemas.idParamSchema),
  validate(schemas.subjectSchema),
  catalogsController.updateSubject
);

router.delete(
  '/subjects/:id', 
  validate(schemas.idParamSchema),
  validate(z.object({ body: z.object({ replacement_id: z.number().int().positive().nullable().optional() }).strict().optional() })),
  catalogsController.deleteSubject
);

// Labels
router.get('/labels', catalogsController.getAllLabels);

router.post(
  '/labels',
  validate(schemas.labelSchema),
  catalogsController.createLabel
);

router.put(
  '/labels/:id',
  validate(schemas.idParamSchema),
  validate(schemas.labelSchema),
  catalogsController.updateLabel
);

router.delete(
  '/labels/:id',
  validate(schemas.idParamSchema),
  catalogsController.deleteLabel
);

// Priorities
router.get('/priorities', catalogsController.getAllPriorities);

router.post(
  '/priorities', 
  validate(schemas.prioritySchema), 
  catalogsController.createPriority
);

router.put(
  '/priorities/:id', 
  validate(schemas.idParamSchema),
  validate(schemas.prioritySchema),
  catalogsController.updatePriority
);

router.delete(
  '/priorities/:id', 
  validate(schemas.idParamSchema),
  catalogsController.deletePriority
);

module.exports = router;
