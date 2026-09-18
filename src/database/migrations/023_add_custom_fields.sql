CREATE TABLE custom_field_definitions (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_external_id VARCHAR(100),
  name VARCHAR(255) NOT NULL,
  field_type VARCHAR(20) NOT NULL CHECK (
    field_type IN ('text', 'number', 'date', 'select', 'multi_select', 'currency', 'member', 'members')
  ),
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  default_value JSONB,
  min_value NUMERIC,
  max_value NUMERIC,
  position_order INTEGER NOT NULL CHECK (position_order >= 0),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (id, board_id),
  UNIQUE (board_id, source_external_id),
  CHECK (max_value IS NULL OR min_value IS NULL OR max_value >= min_value)
);

CREATE UNIQUE INDEX uq_custom_field_definitions_board_name
ON custom_field_definitions(board_id, LOWER(name));

CREATE INDEX idx_custom_field_definitions_board_position
ON custom_field_definitions(board_id, position_order, id);

CREATE TABLE custom_field_options (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  field_id BIGINT NOT NULL,
  option_value VARCHAR(255) NOT NULL,
  label VARCHAR(255) NOT NULL,
  position_order INTEGER NOT NULL CHECK (position_order >= 0),
  FOREIGN KEY (field_id, board_id)
    REFERENCES custom_field_definitions(id, board_id) ON DELETE CASCADE,
  UNIQUE (field_id, option_value),
  UNIQUE (id, field_id)
);

CREATE INDEX idx_custom_field_options_field_position
ON custom_field_options(field_id, position_order, id);

CREATE TABLE custom_field_values (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  field_id BIGINT NOT NULL,
  value JSONB NOT NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, field_id),
  FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (field_id, board_id)
    REFERENCES custom_field_definitions(id, board_id) ON DELETE CASCADE,
  CHECK (jsonb_typeof(value) <> 'null')
);

CREATE INDEX idx_custom_field_values_board_field
ON custom_field_values(board_id, field_id, task_id);
