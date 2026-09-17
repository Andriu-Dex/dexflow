ALTER TABLE user_settings
DROP CONSTRAINT user_settings_last_view_check;

ALTER TABLE user_settings
ADD CONSTRAINT user_settings_last_view_check
CHECK (last_view IN ('table', 'kanban', 'map'));
