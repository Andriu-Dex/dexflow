ALTER TABLE board_portability_events
ADD COLUMN format_name VARCHAR(100);

CREATE TABLE project_participants (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_external_id VARCHAR(100) NOT NULL,
  linked_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  display_name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  project_role VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (board_id, source_external_id),
  UNIQUE (id, board_id),
  CHECK (email IS NULL OR email = LOWER(email))
);

CREATE INDEX idx_project_participants_board_linked_user
ON project_participants(board_id, linked_user_id)
WHERE linked_user_id IS NOT NULL;

CREATE TABLE card_project_participants (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  participant_id BIGINT NOT NULL,
  responsibility VARCHAR(20) NOT NULL
    CHECK (responsibility IN ('owner', 'support', 'reviewer')),
  PRIMARY KEY (task_id, participant_id, responsibility),
  FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (participant_id, board_id)
    REFERENCES project_participants(id, board_id) ON DELETE CASCADE
);

CREATE INDEX idx_card_project_participants_participant
ON card_project_participants(board_id, participant_id, task_id);
