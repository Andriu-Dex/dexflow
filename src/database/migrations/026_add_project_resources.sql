CREATE TABLE project_resources (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_external_id VARCHAR(100),
  name VARCHAR(255) NOT NULL,
  resource_type VARCHAR(20) NOT NULL CHECK (
    resource_type IN ('human', 'hardware', 'software', 'service', 'economic')
  ),
  cost_model VARCHAR(255),
  is_critical BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (id, board_id),
  UNIQUE (board_id, source_external_id)
);

CREATE UNIQUE INDEX uq_project_resources_board_name
ON project_resources(board_id, LOWER(name));

CREATE INDEX idx_project_resources_board_type
ON project_resources(board_id, resource_type, id);

CREATE TABLE card_resources (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  resource_id BIGINT NOT NULL,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, resource_id),
  FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (resource_id, board_id)
    REFERENCES project_resources(id, board_id) ON DELETE CASCADE
);

CREATE INDEX idx_card_resources_resource
ON card_resources(board_id, resource_id, task_id);
