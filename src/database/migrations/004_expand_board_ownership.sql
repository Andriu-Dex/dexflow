CREATE TABLE workspaces (
  id SERIAL PRIMARY KEY,
  owner_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE workspace_members (
  workspace_id INT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE boards (
  id SERIAL PRIMARY KEY,
  workspace_id INT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  visibility VARCHAR(20) NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'workspace', 'public')),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  is_personal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE board_members (
  board_id INT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (board_id, user_id)
);

CREATE INDEX idx_workspaces_owner_id ON workspaces(owner_id);
CREATE INDEX idx_workspace_members_user_id ON workspace_members(user_id);
CREATE INDEX idx_boards_workspace_id ON boards(workspace_id);
CREATE INDEX idx_boards_owner_id ON boards(owner_id);
CREATE INDEX idx_boards_active_workspace ON boards(workspace_id, updated_at DESC)
WHERE is_archived = FALSE;
CREATE INDEX idx_board_members_user_id ON board_members(user_id);

ALTER TABLE columns ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE subjects ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE priorities ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE tasks ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE color_rules ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE user_settings ADD COLUMN board_id INT REFERENCES boards(id) ON DELETE CASCADE;

INSERT INTO workspaces (owner_id, name)
SELECT id, LEFT('Espacio de ' || COALESCE(NULLIF(TRIM(name), ''), 'usuario'), 100)
FROM users;

INSERT INTO workspace_members (workspace_id, user_id, role)
SELECT id, owner_id, 'owner'
FROM workspaces;

INSERT INTO boards (workspace_id, owner_id, name, description, visibility, is_personal)
SELECT id, owner_id, 'Tablero personal', '', 'private', TRUE
FROM workspaces;

INSERT INTO board_members (board_id, user_id, role)
SELECT id, owner_id, 'owner'
FROM boards;

UPDATE columns AS resource
SET board_id = personal_board.id
FROM boards AS personal_board
WHERE personal_board.owner_id = resource.user_id
  AND personal_board.is_personal = TRUE
  AND resource.board_id IS NULL;

UPDATE subjects AS resource
SET board_id = personal_board.id
FROM boards AS personal_board
WHERE personal_board.owner_id = resource.user_id
  AND personal_board.is_personal = TRUE
  AND resource.board_id IS NULL;

UPDATE priorities AS resource
SET board_id = personal_board.id
FROM boards AS personal_board
WHERE personal_board.owner_id = resource.user_id
  AND personal_board.is_personal = TRUE
  AND resource.board_id IS NULL;

UPDATE color_rules AS resource
SET board_id = personal_board.id
FROM boards AS personal_board
WHERE personal_board.owner_id = resource.user_id
  AND personal_board.is_personal = TRUE
  AND resource.board_id IS NULL;

UPDATE user_settings AS resource
SET board_id = personal_board.id
FROM boards AS personal_board
WHERE personal_board.owner_id = resource.user_id
  AND personal_board.is_personal = TRUE
  AND resource.board_id IS NULL;

UPDATE tasks AS resource
SET board_id = parent_column.board_id
FROM columns AS parent_column
WHERE parent_column.id = resource.column_id
  AND resource.board_id IS NULL;

CREATE INDEX idx_columns_board_order ON columns(board_id, position_order, id);
CREATE INDEX idx_subjects_board_name ON subjects(board_id, name);
CREATE INDEX idx_priorities_board_level ON priorities(board_id, level DESC, id);
CREATE INDEX idx_tasks_active_board_order
ON tasks(board_id, column_id, position_order, id)
WHERE deleted_at IS NULL;
CREATE INDEX idx_color_rules_board_id ON color_rules(board_id);
CREATE INDEX idx_user_settings_board_id ON user_settings(board_id);
