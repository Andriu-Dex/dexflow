CREATE INDEX IF NOT EXISTS idx_tasks_active_order
ON tasks(user_id, column_id, position_order, id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_columns_user_order
ON columns(user_id, position_order, id);

CREATE INDEX IF NOT EXISTS idx_color_rules_user_id
ON color_rules(user_id);

CREATE INDEX IF NOT EXISTS idx_images_task_user_created
ON images(task_id, user_id, created_at DESC);
