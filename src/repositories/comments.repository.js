const pool = require('../config/database');

async function listTimeline(boardId, taskId, limit, offset, database = pool) {
  const result = await database.query(
    `WITH timeline AS (
       SELECT
         'comment'::text AS entry_type,
         comment.id AS entry_id,
         comment.created_at,
         comment.updated_at,
         comment.author_id AS actor_id,
         author.name AS actor_name,
         author.email AS actor_email,
         author.avatar_url AS actor_avatar_url,
         comment.content,
         comment.source_author_name,
         comment.source_author_email,
         comment.source_created_at,
         NULL::varchar(64) AS action,
         '{}'::jsonb AS metadata,
         COALESCE(mentions.members, '[]'::jsonb) AS mentions
       FROM comments AS comment
       LEFT JOIN users AS author ON author.id = comment.author_id
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(
           jsonb_build_object(
             'user_id', mentioned_user.id,
             'name', mentioned_user.name,
             'email', mentioned_user.email,
             'avatar_url', mentioned_user.avatar_url
           )
           ORDER BY LOWER(mentioned_user.name), mentioned_user.id
         ) AS members
         FROM comment_mentions AS mention
         JOIN users AS mentioned_user ON mentioned_user.id = mention.mentioned_user_id
         WHERE mention.comment_id = comment.id AND mention.board_id = comment.board_id
       ) AS mentions ON TRUE
       WHERE comment.board_id = $1
         AND comment.task_id = $2
         AND comment.deleted_at IS NULL

       UNION ALL

       SELECT
         'activity'::text AS entry_type,
         activity.id AS entry_id,
         activity.created_at,
         activity.created_at AS updated_at,
         activity.actor_id,
         actor.name AS actor_name,
         actor.email AS actor_email,
         actor.avatar_url AS actor_avatar_url,
         NULL::text AS content,
         NULL::varchar(100) AS source_author_name,
         NULL::varchar(255) AS source_author_email,
         NULL::timestamptz AS source_created_at,
         activity.action,
         activity.metadata,
         '[]'::jsonb AS mentions
       FROM board_activities AS activity
       LEFT JOIN users AS actor ON actor.id = activity.actor_id
       WHERE activity.board_id = $1
         AND activity.task_id = $2
         AND activity.action NOT IN ('comment.created', 'comment.updated')
     )
     SELECT timeline.*, COUNT(*) OVER()::int AS total_count
     FROM timeline
     ORDER BY created_at DESC, entry_id DESC, entry_type ASC
     LIMIT $3 OFFSET $4`,
    [boardId, taskId, limit + 1, offset]
  );
  const hasMore = result.rows.length > limit;
  const visibleRows = hasMore ? result.rows.slice(0, limit) : result.rows;
  const total = result.rows[0]?.total_count || 0;
  return {
    items: visibleRows.map(({ total_count, ...entry }) => entry),
    pagination: {
      limit,
      offset,
      total,
      has_more: hasMore
    }
  };
}

async function replaceMentions(commentId, boardId, mentionedUserIds, database) {
  await database.query(
    'DELETE FROM comment_mentions WHERE comment_id = $1 AND board_id = $2 AND NOT (mentioned_user_id = ANY($3::int[]))',
    [commentId, boardId, mentionedUserIds]
  );
  if (mentionedUserIds.length === 0) return;
  await database.query(
    `INSERT INTO comment_mentions (comment_id, board_id, mentioned_user_id)
     SELECT $1, $2, mentioned_user_id
     FROM UNNEST($3::int[]) AS mentioned_user_id ON CONFLICT (comment_id, mentioned_user_id) DO NOTHING`,
    [commentId, boardId, mentionedUserIds]
  );
}

async function create(boardId, taskId, authorId, content, mentionedUserIds, database) {
  const result = await database.query(
    `INSERT INTO comments (board_id, task_id, author_id, content)
     SELECT $1, task.id, $3, $4
     FROM tasks AS task
     WHERE task.id = $2 AND task.board_id = $1 AND task.deleted_at IS NULL
     RETURNING *`,
    [boardId, taskId, authorId, content]
  );
  const comment = result.rows[0] || null;
  if (comment) await replaceMentions(comment.id, boardId, mentionedUserIds, database);
  return comment;
}

async function findForUpdate(boardId, taskId, commentId, database) {
  const result = await database.query(
    `SELECT comment.*
     FROM comments AS comment
     JOIN tasks AS task
       ON task.id = comment.task_id
       AND task.board_id = comment.board_id
       AND task.deleted_at IS NULL
     WHERE comment.id = $1
       AND comment.task_id = $2
       AND comment.board_id = $3
       AND comment.deleted_at IS NULL
     FOR UPDATE OF comment`,
    [commentId, taskId, boardId]
  );
  return result.rows[0] || null;
}

async function update(boardId, taskId, commentId, content, mentionedUserIds, database) {
  const result = await database.query(
    `UPDATE comments
     SET content = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND task_id = $3 AND board_id = $4 AND deleted_at IS NULL
     RETURNING *`,
    [content, commentId, taskId, boardId]
  );
  const comment = result.rows[0] || null;
  if (comment) await replaceMentions(commentId, boardId, mentionedUserIds, database);
  return comment;
}

async function remove(boardId, taskId, commentId, database) {
  const result = await database.query(
    `UPDATE comments
     SET content = '', deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND task_id = $2 AND board_id = $3 AND deleted_at IS NULL
     RETURNING id`,
    [commentId, taskId, boardId]
  );
  if (result.rowCount > 0) {
    await database.query(
      'DELETE FROM comment_mentions WHERE comment_id = $1 AND board_id = $2',
      [commentId, boardId]
    );
  }
  return result.rowCount > 0;
}

module.exports = {
  listTimeline,
  create,
  findForUpdate,
  update,
  remove
};
