const pool = require('../config/database');

async function list(userId, offset, unread, limit) {
  const result = await pool.query(
    `SELECT kind, source_id, task_id, board_id, task_name, board_name, created_at, read_at
     FROM personal_inbox WHERE recipient_id = $1 AND (NOT $2 OR read_at IS NULL)
     ORDER BY created_at DESC, kind, source_id DESC LIMIT $3 OFFSET $4`,
    [userId, unread, limit, offset]
  );
  return result.rows;
}

async function markRead(userId, kind, sourceId) {
  const target = kind === 'mention'
    ? ['comment_mentions', 'comment_id', 'mentioned_user_id']
    : ['card_members', 'task_id', 'user_id'];
  const [table, source, recipient] = target;
  await pool.query(
    `UPDATE ${table} item SET read_at = CURRENT_TIMESTAMP FROM personal_inbox visible
     WHERE visible.recipient_id = $1 AND visible.kind = $2 AND visible.source_id = $3
       AND item.${recipient} = visible.recipient_id AND item.${source} = visible.source_id
       AND item.board_id = visible.board_id AND item.read_at IS NULL`,
    [userId, kind, sourceId]
  );
}

async function countUnread(userId) {
  const result = await pool.query(
    'SELECT COUNT(*)::int AS count FROM personal_inbox WHERE recipient_id = $1 AND read_at IS NULL', [userId]
  );
  return result.rows[0].count;
}

async function markAllRead(userId) {
  await pool.query(
    `WITH unread AS (
       SELECT kind, source_id FROM personal_inbox WHERE recipient_id = $1 AND read_at IS NULL
     ), marked_assignments AS (
       UPDATE card_members SET read_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND task_id IN (SELECT source_id FROM unread WHERE kind = 'assignment')
     )
     UPDATE comment_mentions SET read_at = CURRENT_TIMESTAMP
     WHERE mentioned_user_id = $1 AND comment_id IN (SELECT source_id FROM unread WHERE kind = 'mention')`,
    [userId]
  );
}
module.exports = { list, markRead, countUnread, markAllRead };
