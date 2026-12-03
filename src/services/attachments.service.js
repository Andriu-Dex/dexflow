const crypto = require('crypto');
const pool = require('../config/database');
const config = require('../config/env');
const activitiesRepository = require('../repositories/activities.repository');
const attachmentsRepository = require('../repositories/attachments.repository');
const tasksRepository = require('../repositories/tasks.repository');
const boardAccessService = require('./board-access.service');
const cloudinaryAdapter = require('../integrations/cloudinary.adapter');
const logger = require('../utils/logger');
const { ConflictError, NotFoundError, ValidationError } = require('../errors/AppError');

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const BOARD_QUOTA_BYTES = 250 * 1024 * 1024;
const UPLOAD_LIFETIME_MINUTES = 15;

const fileTypes = new Map([
  ['jpg', { mimeTypes: ['image/jpeg'], resourceType: 'image' }],
  ['jpeg', { mimeTypes: ['image/jpeg'], resourceType: 'image' }],
  ['png', { mimeTypes: ['image/png'], resourceType: 'image' }],
  ['gif', { mimeTypes: ['image/gif'], resourceType: 'image' }],
  ['webp', { mimeTypes: ['image/webp'], resourceType: 'image' }],
  ['pdf', { mimeTypes: ['application/pdf'], resourceType: 'image' }],
  ['doc', { mimeTypes: ['application/msword'], resourceType: 'raw' }],
  ['docx', { mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], resourceType: 'raw' }],
  ['xls', { mimeTypes: ['application/vnd.ms-excel'], resourceType: 'raw' }],
  ['xlsx', { mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], resourceType: 'raw' }],
  ['ppt', { mimeTypes: ['application/vnd.ms-powerpoint'], resourceType: 'raw' }],
  ['pptx', { mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'], resourceType: 'raw' }],
  ['txt', { mimeTypes: ['text/plain'], resourceType: 'raw' }],
  ['csv', { mimeTypes: ['text/csv', 'application/csv', 'text/plain'], resourceType: 'raw' }]
]);

const allowedFormats = [...fileTypes.keys()];

function attachmentNotFound() {
  return new NotFoundError('Adjunto no encontrado o no tienes acceso.');
}

function hashUploadToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getFileDescriptor(originalName, mimeType, sizeBytes) {
  const extension = originalName.includes('.')
    ? originalName.split('.').pop().toLowerCase()
    : '';
  const type = fileTypes.get(extension);
  if (!type || !type.mimeTypes.includes(mimeType.toLowerCase())) {
    throw new ValidationError('Este tipo de archivo no está permitido.');
  }
  if (sizeBytes > MAX_FILE_BYTES) {
    throw new ValidationError('El archivo excede el límite de 10 MB.');
  }
  return { extension, resourceType: type.resourceType };
}

async function runInTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function ensureCloudinaryConfiguration() {
  if (!config.cloudinary.cloudName || !config.cloudinary.apiKey || !config.cloudinary.apiSecret) {
    throw new ValidationError('El almacenamiento de archivos no está configurado.');
  }
}

async function listAttachments(userId, boardId, taskId) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const task = await tasksRepository.findById(userId, taskId, boardId);
  if (!task) throw attachmentNotFound();
  return attachmentsRepository.listReady(boardId, taskId);
}

async function createUpload(userId, boardId, taskId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  ensureCloudinaryConfiguration();
  const descriptor = getFileDescriptor(data.original_name, data.mime_type, data.size_bytes);
  const uploadToken = crypto.randomBytes(32).toString('hex');
  const publicId = crypto.randomUUID().replaceAll('-', '');
  const folder = `dexflow/boards/${boardId}/cards/${taskId}`;
  const providerKey = `${folder}/${publicId}`;
  const uploadExpiresAt = new Date(Date.now() + UPLOAD_LIFETIME_MINUTES * 60 * 1000);

  const attachment = await runInTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('global_attachment_quota'))");
    const usage = await attachmentsRepository.getStorageUsage(boardId, client);
    if (usage.totalBytes + data.size_bytes > config.cloudinary.attachmentBudgetBytes) {
      throw new ConflictError('Se alcanzó el espacio disponible para archivos. Puedes adjuntar un enlace.');
    }
    if (usage.boardBytes + data.size_bytes > BOARD_QUOTA_BYTES) {
      throw new ConflictError('El tablero alcanzó su cuota de 250 MB en adjuntos.');
    }
    const created = await attachmentsRepository.createPendingFile({
      boardId,
      taskId,
      uploaderId: userId,
      originalName: data.original_name,
      mimeType: data.mime_type.toLowerCase(),
      extension: descriptor.extension,
      sizeBytes: data.size_bytes,
      providerKey,
      resourceType: descriptor.resourceType,
      uploadTokenHash: hashUploadToken(uploadToken),
      uploadExpiresAt
    }, client);
    if (!created) throw attachmentNotFound();
    return created;
  });

  return {
    attachment: {
      id: attachment.id,
      display_name: attachment.display_name,
      status: attachment.status,
      size_bytes: Number(attachment.size_bytes)
    },
    upload: {
      endpoint: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/auto/upload`,
      token: uploadToken,
      expires_at: uploadExpiresAt.toISOString(),
      ...cloudinaryAdapter.generateAttachmentUploadSignature({
        folder,
        publicId,
        allowedFormats
      })
    }
  };
}

async function confirmUpload(userId, boardId, taskId, attachmentId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  ensureCloudinaryConfiguration();
  return runInTransaction(async (client) => {
    const attachment = await attachmentsRepository.findById(
      boardId,
      taskId,
      attachmentId,
      client,
      true
    );
    if (!attachment || attachment.status !== 'pending' || attachment.uploader_id !== userId) {
      throw attachmentNotFound();
    }
    if (attachment.upload_expires_at <= new Date()) {
      throw new ValidationError('La autorización de carga expiró. Inténtalo nuevamente.');
    }
    const sentHash = hashUploadToken(data.upload_token);
    const expectedHash = attachment.upload_token_hash;
    if (!expectedHash || !crypto.timingSafeEqual(Buffer.from(sentHash), Buffer.from(expectedHash))) {
      throw new ValidationError('La autorización de carga no es válida.');
    }
    if (data.public_id !== attachment.provider_key) {
      throw new ValidationError('El archivo cargado no corresponde a esta autorización.');
    }
    if (!cloudinaryAdapter.verifySignature(data.public_id, data.version, data.signature)) {
      throw new ValidationError('La respuesta del proveedor no es válida.');
    }
    const normalizedFormat = data.format.toLowerCase();
    const matchingFormat = normalizedFormat === attachment.extension
      || (normalizedFormat === 'jpg' && attachment.extension === 'jpeg')
      || (normalizedFormat === 'jpeg' && attachment.extension === 'jpg');
    if (
      !matchingFormat
      || data.resource_type !== attachment.resource_type
      || data.bytes !== Number(attachment.size_bytes)
      || data.bytes > MAX_FILE_BYTES
    ) {
      throw new ValidationError('El archivo recibido no coincide con el archivo autorizado.');
    }
    const confirmed = await attachmentsRepository.confirmFile(
      boardId,
      taskId,
      attachmentId,
      data.asset_id,
      client
    );
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'attachment.created',
      metadata: { task_id: taskId, attachment_id: Number(attachmentId) }
    }, client);
    return confirmed;
  });
}

async function createExternalLink(userId, boardId, taskId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const attachment = await attachmentsRepository.createExternalLink(
      boardId,
      taskId,
      userId,
      data.display_name,
      data.url,
      client
    );
    if (!attachment) throw attachmentNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'attachment.link_created',
      metadata: { task_id: taskId, attachment_id: attachment.id }
    }, client);
    return attachment;
  });
}

async function renameAttachment(userId, boardId, taskId, attachmentId, displayName) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const attachment = await attachmentsRepository.rename(
    boardId,
    taskId,
    attachmentId,
    displayName
  );
  if (!attachment) throw attachmentNotFound();
  return attachment;
}

async function setTaskCover(userId, boardId, taskId, attachmentId) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    let attachment = null;
    if (attachmentId !== null) {
      attachment = await attachmentsRepository.findById(
        boardId,
        taskId,
        attachmentId,
        client,
        true
      );
      if (
        !attachment
        || attachment.status !== 'ready'
        || attachment.kind !== 'file'
        || !attachment.mime_type.startsWith('image/')
      ) {
        throw attachmentNotFound();
      }
    }
    const task = await attachmentsRepository.setTaskCover(
      boardId,
      taskId,
      attachmentId,
      client
    );
    if (!task) throw attachmentNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: attachmentId === null ? 'card.cover_removed' : 'card.cover_changed',
      metadata: {
        task_id: taskId,
        ...(attachmentId === null ? {} : { attachment_id: attachmentId })
      }
    }, client);
    return {
      cover_attachment_id: task.cover_attachment_id,
      cover_color: task.cover_color,
      cover_url: attachment
        ? cloudinaryAdapter.generatePrivateDownloadUrl(attachment, {
          download: false,
          expiresInSeconds: 300
        })
        : null
    };
  });
}

async function getAttachmentAccess(userId, boardId, taskId, attachmentId, preview) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const attachment = await attachmentsRepository.findById(boardId, taskId, attachmentId);
  if (!attachment || attachment.status !== 'ready') throw attachmentNotFound();
  if (attachment.kind === 'external_link') {
    return { url: attachment.external_url, expires_at: null };
  }
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  return {
    url: cloudinaryAdapter.generatePrivateDownloadUrl(attachment, {
      download: !preview,
      expiresInSeconds: 300
    }),
    expires_at: expiresAt.toISOString()
  };
}

async function removeProviderAsset(attachment) {
  const result = await cloudinaryAdapter.deleteAsset(attachment.provider_key, {
    resource_type: attachment.resource_type,
    type: attachment.delivery_type,
    invalidate: true
  });
  if (!['ok', 'not found'].includes(result?.result)) {
    throw new Error(`Unexpected Cloudinary deletion result: ${result?.result || 'empty'}`);
  }
}

async function deleteAttachment(userId, boardId, taskId, attachmentId) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const attachment = await runInTransaction(async (client) => {
    const existing = await attachmentsRepository.findById(
      boardId,
      taskId,
      attachmentId,
      client,
      true
    );
    if (!existing || existing.status !== 'ready') throw attachmentNotFound();
    if (existing.kind === 'external_link') {
      await attachmentsRepository.remove(boardId, taskId, attachmentId, client);
    } else {
      await attachmentsRepository.markDeleting(boardId, taskId, attachmentId, client);
    }
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'attachment.deleted',
      metadata: { task_id: taskId, attachment_id: Number(attachmentId) }
    }, client);
    return existing;
  });

  if (attachment.kind === 'external_link') return true;
  try {
    await removeProviderAsset(attachment);
    await attachmentsRepository.remove(boardId, taskId, attachmentId);
  } catch (error) {
    logger.error('Attachment provider cleanup scheduled for retry', {
      attachmentId,
      error: error.message
    });
    await attachmentsRepository.recordCleanupFailure(attachmentId, error.message);
  }
  return true;
}

async function cleanupOrphans(limit = 25) {
  const candidates = await attachmentsRepository.findCleanupCandidates(limit);
  let deletedCount = 0;
  for (const attachment of candidates) {
    try {
      await removeProviderAsset(attachment);
      await attachmentsRepository.remove(attachment.board_id, attachment.task_id, attachment.id);
      deletedCount += 1;
    } catch (error) {
      logger.error('Attachment provider cleanup retry failed', {
        attachmentId: attachment.id,
        error: error.message
      });
      await attachmentsRepository.recordCleanupFailure(attachment.id, error.message);
    }
  }
  return deletedCount;
}

module.exports = {
  MAX_FILE_BYTES,
  BOARD_QUOTA_BYTES,
  listAttachments,
  createUpload,
  confirmUpload,
  createExternalLink,
  renameAttachment,
  setTaskCover,
  getAttachmentAccess,
  deleteAttachment,
  cleanupOrphans,
  getFileDescriptor
};
