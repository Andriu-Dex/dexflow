const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL ||= 'postgres://test:test@127.0.0.1:5432/dexflow_test';
process.env.JWT_SECRET ||= 'test-secret-that-is-not-used-in-production';
process.env.CLOUDINARY_CLOUD_NAME ||= 'test-cloud';
process.env.CLOUDINARY_API_KEY ||= 'test-key';
process.env.CLOUDINARY_API_SECRET ||= 'test-secret';

const pool = require('../src/config/database');
const activitiesRepository = require('../src/repositories/activities.repository');
const attachmentsRepository = require('../src/repositories/attachments.repository');
const tasksRepository = require('../src/repositories/tasks.repository');
const boardAccessService = require('../src/services/board-access.service');
const cloudinaryAdapter = require('../src/integrations/cloudinary.adapter');
const attachmentsService = require('../src/services/attachments.service');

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

test('file validation checks extension, MIME and maximum size together', () => {
  assert.deepEqual(
    attachmentsService.getFileDescriptor('informe.pdf', 'application/pdf', 1024),
    { extension: 'pdf', resourceType: 'image' }
  );
  assert.throws(
    () => attachmentsService.getFileDescriptor('script.pdf', 'application/javascript', 1024),
    (error) => error.statusCode === 400
  );
  assert.throws(
    () => attachmentsService.getFileDescriptor('informe.pdf', 'application/pdf', 11 * 1024 * 1024),
    (error) => error.statusCode === 400
  );
  assert.deepEqual(
    attachmentsService.getFileDescriptor(
      'planificación final.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      2048
    ),
    { extension: 'docx', resourceType: 'raw' }
  );
});

test('attachment reads hide cards outside the authorized board', async (context) => {
  let listCalled = false;
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, tasksRepository, 'findById', async () => null);
  replaceMethod(context, attachmentsRepository, 'listReady', async () => {
    listCalled = true;
  });

  await assert.rejects(
    attachmentsService.listAttachments(1, 2, 99),
    (error) => error.statusCode === 404
  );
  assert.equal(listCalled, false);
});

test('upload confirmation rejects a provider key from another authorization', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, attachmentsRepository, 'findById', async () => ({
    id: 5,
    uploader_id: 7,
    status: 'pending',
    upload_expires_at: new Date(Date.now() + 60_000),
    upload_token_hash: require('crypto').createHash('sha256').update('a'.repeat(64)).digest('hex'),
    provider_key: 'dexflow/boards/2/cards/3/expected',
    extension: 'png',
    resource_type: 'image',
    size_bytes: 100
  }));
  let signatureChecked = false;
  replaceMethod(context, cloudinaryAdapter, 'verifySignature', () => {
    signatureChecked = true;
    return true;
  });
  const { statements } = createTransaction(context);

  await assert.rejects(
    attachmentsService.confirmUpload(7, 2, 3, 5, {
      upload_token: 'a'.repeat(64),
      asset_id: 'asset',
      public_id: 'dexflow/boards/2/cards/3/other',
      resource_type: 'image',
      format: 'png',
      bytes: 100,
      version: 1,
      signature: 'signature'
    }),
    (error) => error.statusCode === 400
  );
  assert.equal(signatureChecked, false);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('provider deletion failures keep metadata for a cleanup retry', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, attachmentsRepository, 'findById', async () => ({
    id: 5,
    board_id: 2,
    task_id: 3,
    kind: 'file',
    status: 'ready',
    provider_key: 'private/file',
    resource_type: 'raw',
    delivery_type: 'authenticated'
  }));
  replaceMethod(context, attachmentsRepository, 'markDeleting', async () => ({}));
  replaceMethod(context, activitiesRepository, 'create', async () => ({}));
  replaceMethod(context, cloudinaryAdapter, 'deleteAsset', async () => {
    throw new Error('provider unavailable');
  });
  let retry;
  replaceMethod(context, attachmentsRepository, 'recordCleanupFailure', async (id, message) => {
    retry = { id, message };
  });
  const { statements } = createTransaction(context);

  assert.equal(await attachmentsService.deleteAttachment(7, 2, 3, 5), true);
  assert.deepEqual(retry, { id: 5, message: 'provider unavailable' });
  assert.deepEqual(statements, ['BEGIN', 'COMMIT', 'RELEASE']);
});

test('only a ready image from the same card can become its cover', async (context) => {
  replaceMethod(context, boardAccessService, 'authorizeBoard', async () => ({}));
  replaceMethod(context, attachmentsRepository, 'findById', async () => ({
    id: 5,
    kind: 'file',
    status: 'ready',
    mime_type: 'application/pdf'
  }));
  let updateCalled = false;
  replaceMethod(context, attachmentsRepository, 'setTaskCover', async () => {
    updateCalled = true;
  });
  const { statements } = createTransaction(context);

  await assert.rejects(
    attachmentsService.setTaskCover(7, 2, 3, 5),
    (error) => error.statusCode === 404
  );
  assert.equal(updateCalled, false);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});
