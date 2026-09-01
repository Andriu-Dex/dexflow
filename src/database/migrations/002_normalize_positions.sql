WITH ranked_columns AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY position_order ASC, created_at ASC, id ASC
    ) - 1)::integer AS normalized_position
  FROM columns
)
UPDATE columns
SET position_order = ranked_columns.normalized_position
FROM ranked_columns
WHERE columns.id = ranked_columns.id;

WITH ranked_tasks AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (
      PARTITION BY user_id, column_id
      ORDER BY position_order ASC, created_at ASC, id ASC
    ) - 1)::integer AS normalized_position
  FROM tasks
  WHERE deleted_at IS NULL
)
UPDATE tasks
SET position_order = ranked_tasks.normalized_position
FROM ranked_tasks
WHERE tasks.id = ranked_tasks.id;
