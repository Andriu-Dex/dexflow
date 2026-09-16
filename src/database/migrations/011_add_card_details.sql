ALTER TABLE tasks
  ADD COLUMN description TEXT NOT NULL DEFAULT '',
  ADD COLUMN start_at TIMESTAMPTZ,
  ADD COLUMN due_at TIMESTAMPTZ,
  ADD COLUMN timezone VARCHAR(64),
  ADD COLUMN reminder_minutes_before INTEGER,
  ADD COLUMN completed_at TIMESTAMPTZ;

UPDATE tasks
SET description = COALESCE(notes, ''),
    due_at = CASE
      WHEN due_date IS NULL THEN NULL
      ELSE (due_date::timestamp + TIME '23:59:59') AT TIME ZONE 'UTC'
    END
WHERE description = '';

ALTER TABLE tasks
  ADD CONSTRAINT chk_tasks_timezone_length
    CHECK (timezone IS NULL OR CHAR_LENGTH(timezone) BETWEEN 1 AND 64),
  ADD CONSTRAINT chk_tasks_reminder_minutes
    CHECK (reminder_minutes_before IS NULL OR reminder_minutes_before BETWEEN 0 AND 525600),
  ADD CONSTRAINT chk_tasks_date_order
    CHECK (start_at IS NULL OR due_at IS NULL OR start_at <= due_at);

CREATE INDEX idx_tasks_board_due_at
ON tasks(board_id, due_at)
WHERE deleted_at IS NULL AND due_at IS NOT NULL;

CREATE INDEX idx_tasks_board_completed_at
ON tasks(board_id, completed_at)
WHERE deleted_at IS NULL;
