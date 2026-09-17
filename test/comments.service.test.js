const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const commentsRepository = require('../src/repositories/comments.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const boardAccessService = require('../src/services/board-access.service');
const commentsService = require('../src/services/comments.service');

function replaceMethod(context, object, method, replacement) {
  const original = object[method];
  object[method] = replacement;
  context.after(() => {
    object[method] = original;
  });
}

function createTransaction(context) {
  const statements = [];
  const client = {
    async query(statement) {
      statements.push(statement);
      return { rows: [], rowCount: 0 };
    },
    release() {
      statements.push('RELEASE');
    }
  };
  replaceMethod(context, pool, 'connect', async () => client);
  return { client, statements };
}

test('timeline reads authorize the board and hide cards outside its scope', async (context) => {
  let repositoryCalled = false;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, tasksRepository, 'findById', async () => null);
  replaceMethod(context, commentsRepository, 'listTimeline', async () => {
    repositoryCalled = true;
  });

  await assert.rejects(
    commentsService.listTimeline(1, 2, 99, { limit: 25, offset: 0 }),
    (error) => error.statusCode === 404
  );
  assert.equal(repositoryCalled, false);
});

test('only the author can edit a comment', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({ role: 'admin' }));
  replaceMethod(context, commentsRepository, 'findForUpdate', async () => ({
    id: 5,
    author_id: 8
  }));
  const { statements } = createTransaction(context);

  await assert.rejects(
    commentsService.updateComment(7, 2, 3, 5, {
      content: 'Intento de edición',
      mentioned_user_ids: []
    }),
    (error) => error.statusCode === 403
  );
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('administrators can delete another author comment without storing its content in activity', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({ role: 'admin' }));
  replaceMethod(context, commentsRepository, 'findForUpdate', async () => ({
    id: 5,
    author_id: 8,
    content: 'Contenido privado'
  }));
  replaceMethod(context, commentsRepository, 'remove', async () => true);
  let activity;
  replaceMethod(context, activitiesRepository, 'create', async (input) => {
    activity = input;
  });
  const { statements } = createTransaction(context);

  assert.equal(await commentsService.deleteComment(7, 2, 3, 5), true);
  assert.equal(activity.action, 'comment.deleted');
  assert.deepEqual(activity.metadata, { task_id: 3, comment_id: 5, author_id: 8 });
  assert.equal(JSON.stringify(activity).includes('Contenido privado'), false);
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});
