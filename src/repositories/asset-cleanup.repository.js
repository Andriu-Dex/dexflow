const pool = require('../config/database');

async function queueCardAssets(database, boardId, taskId = null) {
  await database.query(`
    INSERT INTO asset_cleanup_jobs (provider_key, resource_type, delivery_type, not_before)
    SELECT provider_key, resource_type, delivery_type,
      CASE WHEN status = 'pending' THEN GREATEST(CURRENT_TIMESTAMP, upload_expires_at) + INTERVAL '5 minutes'
           ELSE CURRENT_TIMESTAMP END
    FROM attachments WHERE board_id = $1 AND ($2::int IS NULL OR task_id = $2) AND kind = 'file'
    ON CONFLICT (provider_key) DO UPDATE
      SET not_before = GREATEST(asset_cleanup_jobs.not_before, EXCLUDED.not_before)
  `, [boardId, taskId]);
  await database.query(`
    INSERT INTO asset_cleanup_jobs (provider_key, resource_type, delivery_type)
    SELECT DISTINCT image.public_id, COALESCE(image.resource_type, 'image'), 'upload'
    FROM images image JOIN tasks task ON task.id = image.task_id
    WHERE task.board_id = $1 AND ($2::int IS NULL OR task.id = $2)
      AND NOT EXISTS (
        SELECT 1 FROM images shared JOIN tasks other ON other.id = shared.task_id
        WHERE shared.public_id = image.public_id
          AND (other.board_id <> $1 OR ($2::int IS NOT NULL AND other.id <> $2))
      )
    ON CONFLICT (provider_key) DO NOTHING
  `, [boardId, taskId]);
  // Clear covers first: task/attachment foreign keys intentionally prohibit orphaned covers.
  await database.query('UPDATE tasks SET cover_attachment_id = NULL WHERE board_id = $1 AND ($2::int IS NULL OR id = $2)', [boardId, taskId]);
  await database.query('DELETE FROM attachments WHERE board_id = $1 AND ($2::int IS NULL OR task_id = $2)', [boardId, taskId]);
}

async function claimJobs(limit) {
  const result = await pool.query(`
    WITH candidates AS (
      SELECT id FROM asset_cleanup_jobs
      WHERE not_before <= CURRENT_TIMESTAMP AND (locked_until IS NULL OR locked_until < CURRENT_TIMESTAMP)
      ORDER BY not_before, id FOR UPDATE SKIP LOCKED LIMIT $1
    )
    UPDATE asset_cleanup_jobs job SET locked_until = CURRENT_TIMESTAMP + INTERVAL '5 minutes'
    FROM candidates WHERE job.id = candidates.id RETURNING job.*
  `, [limit]);
  return result.rows;
}

async function completeJob(id) {
  await pool.query('DELETE FROM asset_cleanup_jobs WHERE id = $1', [id]);
}

async function retryJob(id) {
  await pool.query(`UPDATE asset_cleanup_jobs
    SET attempts = attempts + 1, last_error = 'Provider deletion failed', locked_until = NULL,
        not_before = CURRENT_TIMESTAMP + INTERVAL '15 minutes' WHERE id = $1`, [id]);
}

module.exports = { queueCardAssets, claimJobs, completeJob, retryJob };
