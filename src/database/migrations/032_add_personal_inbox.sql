ALTER TABLE card_members ADD COLUMN read_at TIMESTAMPTZ;
ALTER TABLE comment_mentions ADD COLUMN read_at TIMESTAMPTZ;

CREATE VIEW personal_inbox AS
SELECT event.*, task.name AS task_name, board.name AS board_name
FROM (
  SELECT 'assignment'::text AS kind, task_id::bigint AS source_id, task_id, board_id,
         user_id AS recipient_id, created_at, read_at
  FROM card_members WHERE assigned_by <> user_id
  UNION ALL
  SELECT 'mention', mention.comment_id, comment.task_id, mention.board_id,
         mention.mentioned_user_id, mention.created_at, mention.read_at
  FROM comment_mentions mention
  JOIN comments comment ON comment.id = mention.comment_id AND comment.board_id = mention.board_id
  WHERE comment.deleted_at IS NULL AND comment.author_id <> mention.mentioned_user_id
) event
JOIN board_members member ON member.board_id = event.board_id AND member.user_id = event.recipient_id
JOIN boards board ON board.id = event.board_id AND NOT board.is_archived
JOIN tasks task ON task.id = event.task_id AND task.board_id = event.board_id AND task.deleted_at IS NULL;
