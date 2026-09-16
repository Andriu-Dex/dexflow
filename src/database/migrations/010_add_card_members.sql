ALTER TABLE tasks
ADD CONSTRAINT uq_tasks_id_board UNIQUE (id, board_id);

CREATE TABLE card_members (
  task_id INTEGER NOT NULL,
  board_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, user_id),
  CONSTRAINT fk_card_members_task_board
    FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_card_members_board_user
    FOREIGN KEY (board_id, user_id)
    REFERENCES board_members(board_id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_card_members_user_board
ON card_members(user_id, board_id, task_id);

INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
SELECT task.id, task.board_id, matched_member.user_id, task.user_id
FROM tasks AS task
JOIN LATERAL (
  SELECT MIN(board_member.user_id) AS user_id
  FROM board_members AS board_member
  JOIN users AS board_user ON board_user.id = board_member.user_id
  WHERE board_member.board_id = task.board_id
    AND (
      LOWER(BTRIM(board_user.email)) = LOWER(BTRIM(task.assignee))
      OR LOWER(BTRIM(board_user.name)) = LOWER(BTRIM(task.assignee))
    )
  HAVING COUNT(*) = 1
) AS matched_member ON TRUE
WHERE task.board_id IS NOT NULL
  AND NULLIF(BTRIM(task.assignee), '') IS NOT NULL
ON CONFLICT (task_id, user_id) DO NOTHING;
