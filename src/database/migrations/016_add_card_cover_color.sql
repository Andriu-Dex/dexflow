ALTER TABLE tasks
ADD COLUMN cover_color VARCHAR(7);

ALTER TABLE tasks
ADD CONSTRAINT chk_tasks_cover_color
CHECK (cover_color IS NULL OR cover_color ~ '^#[0-9A-Fa-f]{6}$');
