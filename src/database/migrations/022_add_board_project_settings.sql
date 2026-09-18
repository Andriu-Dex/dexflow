CREATE TABLE board_project_settings (
  board_id INTEGER PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
  project_name VARCHAR(255) NOT NULL,
  organization VARCHAR(255),
  course VARCHAR(255),
  group_name VARCHAR(255),
  methodology VARCHAR(100),
  project_start DATE,
  project_end DATE,
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  work_days JSONB NOT NULL DEFAULT '["monday", "tuesday", "wednesday", "thursday", "friday"]'::jsonb,
  hours_per_workday NUMERIC(4, 2) NOT NULL DEFAULT 8,
  weekends_non_working BOOLEAN NOT NULL DEFAULT TRUE,
  status_snapshot_date DATE,
  status_snapshot_purpose TEXT,
  project_manager_participant_id BIGINT REFERENCES project_participants(id) ON DELETE SET NULL,
  reviewer_participant_id BIGINT REFERENCES project_participants(id) ON DELETE SET NULL,
  source_format VARCHAR(100),
  source_version VARCHAR(20),
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (project_end IS NULL OR project_start IS NULL OR project_end >= project_start),
  CHECK (currency ~ '^[A-Z]{3}$'),
  CHECK (CHAR_LENGTH(timezone) BETWEEN 1 AND 64),
  CHECK (jsonb_typeof(work_days) = 'array'),
  CHECK (hours_per_workday > 0 AND hours_per_workday <= 24)
);

CREATE INDEX idx_board_project_settings_manager
ON board_project_settings(board_id, project_manager_participant_id)
WHERE project_manager_participant_id IS NOT NULL;

CREATE INDEX idx_board_project_settings_reviewer
ON board_project_settings(board_id, reviewer_participant_id)
WHERE reviewer_participant_id IS NOT NULL;
