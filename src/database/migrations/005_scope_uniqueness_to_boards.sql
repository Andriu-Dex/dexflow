ALTER TABLE columns DROP CONSTRAINT IF EXISTS columns_user_id_name_key;
ALTER TABLE subjects DROP CONSTRAINT IF EXISTS subjects_user_id_name_key;
ALTER TABLE priorities DROP CONSTRAINT IF EXISTS priorities_user_id_name_key;
ALTER TABLE user_settings DROP CONSTRAINT IF EXISTS user_settings_user_id_key;

ALTER TABLE columns
  ADD CONSTRAINT columns_board_id_name_key UNIQUE (board_id, name);

ALTER TABLE subjects
  ADD CONSTRAINT subjects_board_id_name_key UNIQUE (board_id, name);

ALTER TABLE priorities
  ADD CONSTRAINT priorities_board_id_name_key UNIQUE (board_id, name);

ALTER TABLE user_settings
  ADD CONSTRAINT user_settings_board_id_user_id_key UNIQUE (board_id, user_id);

ALTER TABLE user_settings
  ADD COLUMN color_rules_enabled BOOLEAN NOT NULL DEFAULT FALSE;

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

ALTER TABLE columns ALTER COLUMN board_id SET NOT NULL;
ALTER TABLE subjects ALTER COLUMN board_id SET NOT NULL;
ALTER TABLE priorities ALTER COLUMN board_id SET NOT NULL;
ALTER TABLE tasks ALTER COLUMN board_id SET NOT NULL;
ALTER TABLE color_rules ALTER COLUMN board_id SET NOT NULL;
ALTER TABLE user_settings ALTER COLUMN board_id SET NOT NULL;
