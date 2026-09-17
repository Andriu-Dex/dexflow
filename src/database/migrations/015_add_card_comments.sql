ALTER TABLE board_activities
ADD COLUMN task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;

UPDATE board_activities AS activity
SET task_id = (activity.metadata ->> 'task_id')::integer
WHERE activity.metadata ? 'task_id'
  AND (activity.metadata ->> 'task_id') ~ '^[1-9][0-9]*$'
  AND EXISTS (
    SELECT 1
    FROM tasks AS task
    WHERE task.id = (activity.metadata ->> 'task_id')::integer
      AND task.board_id = activity.board_id
  );

CREATE INDEX idx_board_activities_task_created
ON board_activities(board_id, task_id, created_at DESC, id DESC)
WHERE task_id IS NOT NULL;

CREATE TABLE comments (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_comments_id_board UNIQUE (id, board_id),
  CONSTRAINT fk_comments_task_board
    FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_comments_content_length
    CHECK (deleted_at IS NOT NULL OR CHAR_LENGTH(BTRIM(content)) BETWEEN 1 AND 10000)
);

CREATE INDEX idx_comments_board_task_created
ON comments(board_id, task_id, created_at DESC, id DESC)
WHERE deleted_at IS NULL;

CREATE TABLE comment_mentions (
  comment_id BIGINT NOT NULL,
  board_id INTEGER NOT NULL,
  mentioned_user_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (comment_id, mentioned_user_id),
  CONSTRAINT fk_comment_mentions_comment_board
    FOREIGN KEY (comment_id, board_id)
    REFERENCES comments(id, board_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_comment_mentions_board_member
    FOREIGN KEY (board_id, mentioned_user_id)
    REFERENCES board_members(board_id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_comment_mentions_user
ON comment_mentions(mentioned_user_id, board_id, comment_id);
