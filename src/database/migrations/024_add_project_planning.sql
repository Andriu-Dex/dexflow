ALTER TABLE tasks
ADD COLUMN card_type VARCHAR(30) NOT NULL DEFAULT 'activity'
  CHECK (card_type IN ('activity', 'milestone', 'governance_reference', 'sprint_control'));

CREATE TABLE project_sprints (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_external_id VARCHAR(100),
  name VARCHAR(255) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  report_date DATE NOT NULL,
  sprint_type VARCHAR(100) NOT NULL,
  report_name TEXT NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (
    status IN ('planned', 'active', 'in_review', 'completed', 'cancelled')
  ),
  position_order INTEGER NOT NULL CHECK (position_order >= 0),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (id, board_id),
  UNIQUE (board_id, source_external_id),
  CHECK (end_date >= start_date)
);

CREATE UNIQUE INDEX uq_project_sprints_board_name
ON project_sprints(board_id, LOWER(name));

CREATE INDEX idx_project_sprints_board_position
ON project_sprints(board_id, position_order, id);

CREATE TABLE card_sprints (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  sprint_id BIGINT NOT NULL,
  PRIMARY KEY (task_id, sprint_id),
  FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (sprint_id, board_id)
    REFERENCES project_sprints(id, board_id) ON DELETE CASCADE
);

CREATE INDEX idx_card_sprints_sprint
ON card_sprints(board_id, sprint_id, task_id);

CREATE TABLE card_deliverables (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER PRIMARY KEY,
  title TEXT,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  classification VARCHAR(100) NOT NULL,
  counts_as_deliverable BOOLEAN NOT NULL DEFAULT FALSE,
  evidence_required JSONB NOT NULL DEFAULT '[]'::jsonb,
  acceptance_status VARCHAR(30) NOT NULL CHECK (
    acceptance_status IN ('not_applicable', 'pending_review', 'accepted', 'rejected', 'changes_requested')
  ),
  reviewer_participant_id BIGINT REFERENCES project_participants(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_comments TEXT,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  CHECK (jsonb_typeof(evidence_required) = 'array')
);

CREATE INDEX idx_card_deliverables_board_status
ON card_deliverables(board_id, acceptance_status, task_id);

CREATE INDEX idx_card_deliverables_reviewer
ON card_deliverables(board_id, reviewer_participant_id)
WHERE reviewer_participant_id IS NOT NULL;
