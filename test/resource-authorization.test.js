const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const catalogsRepository = require('../src/repositories/catalogs.repository');
const columnsRepository = require('../src/repositories/columns.repository');
const imagesRepository = require('../src/repositories/images.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const catalogsService = require('../src/services/catalogs.service');
const columnsService = require('../src/services/columns.service');
const imagesService = require('../src/services/images.service');
const tasksService = require('../src/services/tasks.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

test('columns CRUD always passes the authenticated user id', async (context) => {
  const calls = [];
  replaceMethod(context, columnsRepository, 'findAll', async (userId) => {
    calls.push(['read', userId]);
    return [{ id: 1 }];
  });
  replaceMethod(context, columnsRepository, 'create', async (userId) => {
    calls.push(['create', userId]);
    return { id: 2 };
  });
  replaceMethod(context, columnsRepository, 'update', async (userId, id) => {
    calls.push(['update', userId, id]);
    return { id };
  });
  replaceMethod(context, columnsRepository, 'deleteColumn', async (userId, id) => {
    calls.push(['delete', userId, id]);
    return true;
  });

  await columnsService.getAllColumns(7);
  await columnsService.createColumn(7, { name: 'Nueva', color: '#fff' });
  await columnsService.updateColumn(7, 2, { name: 'Editada', color: '#000' });
  await columnsService.deleteColumn(7, 2);

  assert.deepEqual(calls, [
    ['read', 7],
    ['create', 7],
    ['update', 7, 2],
    ['delete', 7, 2]
  ]);
});

test('catalog CRUD always passes the authenticated user id', async (context) => {
  const calls = [];
  replaceMethod(context, catalogsRepository, 'findAllSubjects', async (userId) => {
    calls.push(['read', userId]);
    return [{ id: 1 }];
  });
  replaceMethod(context, catalogsRepository, 'createSubject', async (userId) => {
    calls.push(['create', userId]);
    return { id: 2 };
  });
  replaceMethod(context, catalogsRepository, 'updateSubject', async (userId, id) => {
    calls.push(['update', userId, id]);
    return { id };
  });
  replaceMethod(context, catalogsRepository, 'deleteSubject', async (userId, id) => {
    calls.push(['delete', userId, id]);
    return true;
  });

  await catalogsService.getAllSubjects(9);
  await catalogsService.createSubject(9, { name: 'Diseño', color: '#fff' });
  await catalogsService.updateSubject(9, 2, { name: 'Diseño', color: '#000' });
  await catalogsService.deleteSubject(9, 2);

  assert.deepEqual(calls, [
    ['read', 9],
    ['create', 9],
    ['update', 9, 2],
    ['delete', 9, 2]
  ]);
});

test('task CRUD rejects resources outside the authenticated user scope', async (context) => {
  replaceMethod(context, columnsRepository, 'findById', async () => ({ id: 1 }));
  replaceMethod(context, tasksRepository, 'update', async () => null);
  replaceMethod(context, tasksRepository, 'softDelete', async () => false);

  await assert.rejects(
    tasksService.updateTask(4, 99, { name: 'Ajena', column_id: 1 }),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    tasksService.softDeleteTask(4, 99),
    (error) => error.statusCode === 404
  );
});

test('task CRUD always passes the authenticated user id', async (context) => {
  const calls = [];
  replaceMethod(context, columnsRepository, 'findById', async (userId) => {
    calls.push(['validate-column', userId]);
    return { id: 1 };
  });
  replaceMethod(context, tasksRepository, 'findAllActive', async (userId) => {
    calls.push(['read', userId]);
    return [];
  });
  replaceMethod(context, tasksRepository, 'create', async (userId) => {
    calls.push(['create', userId]);
    return { id: 2 };
  });
  replaceMethod(context, tasksRepository, 'update', async (userId, id) => {
    calls.push(['update', userId, id]);
    return { id };
  });
  replaceMethod(context, tasksRepository, 'softDelete', async (userId, id) => {
    calls.push(['delete', userId, id]);
    return true;
  });

  await tasksService.getAllActive(5);
  await tasksService.createTask(5, { name: 'Nueva', column_id: 1 });
  await tasksService.updateTask(5, 2, { name: 'Editada', column_id: 1 });
  await tasksService.softDeleteTask(5, 2);

  assert.deepEqual(calls, [
    ['read', 5],
    ['validate-column', 5],
    ['create', 5],
    ['validate-column', 5],
    ['update', 5, 2],
    ['delete', 5, 2]
  ]);
});

test('columns and catalogs hide resources outside the authenticated user scope', async (context) => {
  replaceMethod(context, columnsRepository, 'update', async () => null);
  replaceMethod(context, catalogsRepository, 'updateSubject', async () => null);
  replaceMethod(context, catalogsRepository, 'deletePriority', async () => false);

  await assert.rejects(
    columnsService.updateColumn(4, 99, { name: 'Ajena', color: '#fff' }),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    catalogsService.updateSubject(4, 99, { name: 'Ajena', color: '#fff' }),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    catalogsService.deletePriority(4, 99),
    (error) => error.statusCode === 404
  );
});

test('image operations reject tasks and images outside the user scope', async (context) => {
  let imagesQueried = false;
  replaceMethod(context, tasksRepository, 'findById', async () => null);
  replaceMethod(context, imagesRepository, 'findByTaskId', async () => {
    imagesQueried = true;
    return [];
  });
  replaceMethod(context, imagesRepository, 'deleteImage', async () => null);

  await assert.rejects(
    imagesService.getImagesByTaskId(4, 99),
    (error) => error.statusCode === 404
  );
  assert.equal(imagesQueried, false);
  await assert.rejects(
    imagesService.deleteImage(4, 99),
    (error) => error.statusCode === 404
  );
});
