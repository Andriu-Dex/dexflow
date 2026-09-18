CREATE TABLE project_views (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  view_kind VARCHAR(30) NOT NULL CHECK (view_kind IN ('phase','sprint','deliverable','review','status','card_type','calendar')),
  filter_value VARCHAR(255),
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(configuration) = 'object'),
  position_order INTEGER NOT NULL CHECK (position_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (board_id, name)
);
CREATE INDEX idx_project_views_board_position ON project_views(board_id, position_order, id);

CREATE TABLE project_policies (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  policy_type VARCHAR(30) NOT NULL CHECK (policy_type IN ('acceptance','evidence')),
  configuration JSONB NOT NULL CHECK (jsonb_typeof(configuration) = 'object'),
  enforcement_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (board_id, policy_type)
);

CREATE TABLE automation_drafts (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  trigger_text TEXT NOT NULL,
  condition_text TEXT NOT NULL,
  action_text TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (board_id, name)
);
CREATE INDEX idx_automation_drafts_board ON automation_drafts(board_id, id);
