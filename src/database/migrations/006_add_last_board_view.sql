ALTER TABLE user_settings
  ADD COLUMN last_view VARCHAR(20) NOT NULL DEFAULT 'table'
  CHECK (last_view IN ('table', 'kanban'));
