const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const tasksRepository = require('../src/repositories/tasks.repository');
const columnsRepository = require('../src/repositories/columns.repository');
const catalogsRepository = require('../src/repositories/catalogs.repository');
const tasksService = require('../src/services/tasks.service');

function validTask(overrides = {}) {
  return {
    name: 'Preparar informe',
    notes: '',
    due_date: null,
    assignee: '',
    column_id: 10,
    subject_id: 20,
    priority_id: 30,
    ...overrides
  };
}

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

test('createTask rejects a subject owned by another user', async (context) => {
  let createCalled = false;

  replaceMethod(context, columnsRepository, 'findById', async () => ({ id: 10 }));
  replaceMethod(context, catalogsRepository, 'findSubjectById', async () => null);
  replaceMethod(context, catalogsRepository, 'findPriorityById', async () => ({ id: 30 }));
  replaceMethod(context, tasksRepository, 'create', async () => {
    createCalled = true;
  });

  await assert.rejects(
    tasksService.createTask(1, validTask()),
    /La materia especificada no existe o no te pertenece/
  );
  assert.equal(createCalled, false);
});

test('updateTask rejects a priority owned by another user', async (context) => {
  let updateCalled = false;

  replaceMethod(context, columnsRepository, 'findById', async () => ({ id: 10 }));
  replaceMethod(context, catalogsRepository, 'findSubjectById', async () => ({ id: 20 }));
  replaceMethod(context, catalogsRepository, 'findPriorityById', async () => null);
  replaceMethod(context, tasksRepository, 'update', async () => {
    updateCalled = true;
  });

  await assert.rejects(
    tasksService.updateTask(1, 99, validTask()),
    /La prioridad especificada no existe o no te pertenece/
  );
  assert.equal(updateCalled, false);
});

test('createTask persists a task when all relationships belong to the user', async (context) => {
  const expected = { id: 99, ...validTask() };

  replaceMethod(context, columnsRepository, 'findById', async () => ({ id: 10 }));
  replaceMethod(context, catalogsRepository, 'findSubjectById', async () => ({ id: 20 }));
  replaceMethod(context, catalogsRepository, 'findPriorityById', async () => ({ id: 30 }));
  replaceMethod(context, tasksRepository, 'create', async () => expected);

  assert.deepEqual(await tasksService.createTask(1, validTask()), expected);
});

test('permanent deletion explains when attachments must be removed first', async (context) => {
  const databaseError = new Error('foreign key violation');
  databaseError.code = '23503';
  databaseError.constraint = 'fk_attachments_task_board';
  replaceMethod(context, tasksRepository, 'hardDelete', async () => {
    throw databaseError;
  });

  await assert.rejects(
    tasksService.hardDeleteTask(1, 99),
    (error) => error.statusCode === 409 && /adjuntos/.test(error.message)
  );
});
