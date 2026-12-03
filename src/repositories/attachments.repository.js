const pool = require('../config/database');

const selection = `
  attachment.id,
  attachment.board_id,
  attachment.task_id,
  attachment.uploader_id,
  attachment.kind,
  attachment.status,
  attachment.display_name,
  attachment.original_name,
  attachment.mime_type,
  attachment.extension,
  attachment.size_bytes,
  attachment.provider,
  attachment.provider_asset_id,
  attachment.provider_key,
  attachment.resource_type,
  attachment.delivery_type,
  attachment.external_url,
  attachment.upload_token_hash,
  attachment.upload_expires_at,
  attachment.cleanup_attempts,
  attachment.cleanup_after,
  attachment.created_at,
  attachment.updated_at,
  uploader.name AS uploader_name,
  uploader.avatar_url AS uploader_avatar_url
`;

async function getStorageUsage(boardId, database = pool) {
  const result = await database.query(
    `SELECT COALESCE(SUM(size_bytes) FILTER (WHERE board_id = $1), 0)::bigint AS board_bytes,
            COALESCE(SUM(size_bytes), 0)::bigint AS total_bytes
     FROM attachments
     WHERE kind = 'file'
       AND (
         status = 'ready'
         OR status = 'deleting'
         OR (status = 'pending' AND upload_expires_at > CURRENT_TIMESTAMP)
       )`,
    [boardId]
  );
  return { boardBytes: Number(result.rows[0].board_bytes), totalBytes: Number(result.rows[0].total_bytes) };
}

async function createPendingFile(input, database = pool) {
  const result = await database.query(
    `INSERT INTO attachments (
       board_id, task_id, uploader_id, kind, status, display_name, original_name,
       mime_type, extension, size_bytes, provider, provider_key, resource_type,
       delivery_type, upload_token_hash, upload_expires_at
     )
     SELECT
       $1, task.id, $3, 'file', 'pending', $4, $4, $5, $6, $7,
       'cloudinary', $8, $9, 'authenticated', $10, $11
     FROM tasks AS task
     WHERE task.id = $2 AND task.board_id = $1 AND task.deleted_at IS NULL
     RETURNING *`,
    [
      input.boardId,
      input.taskId,
      input.uploaderId,
      input.originalName,
      input.mimeType,
      input.extension,
      input.sizeBytes,
      input.providerKey,
      input.resourceType,
      input.uploadTokenHash,
      input.uploadExpiresAt
    ]
  );
  return result.rows[0] || null;
}

async function listReady(boardId, taskId, database = pool) {
  const result = await database.query(
    `SELECT ${selection}
     FROM attachments AS attachment
     LEFT JOIN users AS uploader ON uploader.id = attachment.uploader_id
     JOIN tasks AS task
       ON task.id = attachment.task_id
       AND task.board_id = attachment.board_id
       AND task.deleted_at IS NULL
     WHERE attachment.board_id = $1
       AND attachment.task_id = $2
       AND attachment.status = 'ready'
     ORDER BY attachment.created_at DESC, attachment.id DESC`,
    [boardId, taskId]
  );
  return result.rows;
}

async function findById(boardId, taskId, attachmentId, database = pool, forUpdate = false) {
  const result = await database.query(
    `SELECT ${selection}
     FROM attachments AS attachment
     LEFT JOIN users AS uploader ON uploader.id = attachment.uploader_id
     JOIN tasks AS task
       ON task.id = attachment.task_id
       AND task.board_id = attachment.board_id
       AND task.deleted_at IS NULL
     WHERE attachment.id = $1
       AND attachment.task_id = $2
       AND attachment.board_id = $3
     ${forUpdate ? 'FOR UPDATE OF attachment' : ''}`,
    [attachmentId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function confirmFile(boardId, taskId, attachmentId, providerAssetId, database = pool) {
  const result = await database.query(
    `UPDATE attachments
     SET status = 'ready',
         provider_asset_id = $1,
         upload_token_hash = NULL,
         upload_expires_at = NULL,
         cleanup_error = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND task_id = $3 AND board_id = $4 AND status = 'pending'
     RETURNING *`,
    [providerAssetId, attachmentId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function createExternalLink(boardId, taskId, uploaderId, displayName, url, database = pool) {
  const result = await database.query(
    `INSERT INTO attachments (
       board_id, task_id, uploader_id, kind, status, display_name, external_url
     )
     SELECT $1, task.id, $3, 'external_link', 'ready', $4, $5
     FROM tasks AS task
     WHERE task.id = $2 AND task.board_id = $1 AND task.deleted_at IS NULL
     RETURNING *`,
    [boardId, taskId, uploaderId, displayName, url]
  );
  return result.rows[0] || null;
}

async function rename(boardId, taskId, attachmentId, displayName, database = pool) {
  const result = await database.query(
    `UPDATE attachments
     SET display_name = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND task_id = $3 AND board_id = $4 AND status = 'ready'
     RETURNING *`,
    [displayName, attachmentId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function setTaskCover(boardId, taskId, attachmentId, database = pool) {
  const result = attachmentId === null
    ? await database.query(
      `UPDATE tasks
       SET cover_attachment_id = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND board_id = $2 AND deleted_at IS NULL
       RETURNING id, cover_attachment_id, cover_color`,
      [taskId, boardId]
    )
    : await database.query(
      `UPDATE tasks AS task
       SET cover_attachment_id = $3, cover_color = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE task.id = $1
         AND task.board_id = $2
         AND task.deleted_at IS NULL
         AND EXISTS (
           SELECT 1
           FROM attachments AS attachment
           WHERE attachment.id = $3
             AND attachment.task_id = task.id
             AND attachment.board_id = task.board_id
             AND attachment.kind = 'file'
             AND attachment.status = 'ready'
             AND attachment.mime_type LIKE 'image/%'
         )
       RETURNING task.id, task.cover_attachment_id, task.cover_color`,
      [taskId, boardId, attachmentId]
    );
  return result.rows[0] || null;
}

async function markDeleting(boardId, taskId, attachmentId, database = pool) {
  const result = await database.query(
    `UPDATE attachments
     SET status = 'deleting', cleanup_after = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND task_id = $2 AND board_id = $3 AND kind = 'file'
     RETURNING *`,
    [attachmentId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function remove(boardId, taskId, attachmentId, database = pool) {
  const result = await database.query(
    'DELETE FROM attachments WHERE id = $1 AND task_id = $2 AND board_id = $3 RETURNING id',
    [attachmentId, taskId, boardId]
  );
  return result.rowCount > 0;
}

async function recordCleanupFailure(attachmentId, message, database = pool) {
  await database.query(
    `UPDATE attachments
     SET status = 'deleting',
         cleanup_attempts = cleanup_attempts + 1,
         cleanup_error = $2,
         cleanup_after = CURRENT_TIMESTAMP + (
           LEAST(POWER(2, cleanup_attempts + 1), 24)::text || ' hours'
         )::interval,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [attachmentId, message.slice(0, 1000)]
  );
}

async function findCleanupCandidates(limit = 25, database = pool) {
  const result = await database.query(
    `SELECT *
     FROM attachments
     WHERE kind = 'file'
       AND (
         (status = 'pending' AND upload_expires_at <= CURRENT_TIMESTAMP)
         OR (status = 'deleting' AND cleanup_after <= CURRENT_TIMESTAMP)
       )
     ORDER BY COALESCE(cleanup_after, upload_expires_at) ASC, id ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

module.exports = {
  getStorageUsage,
  createPendingFile,
  listReady,
  findById,
  confirmFile,
  createExternalLink,
  rename,
  setTaskCover,
  markDeleting,
  remove,
  recordCleanupFailure,
  findCleanupCandidates
};
