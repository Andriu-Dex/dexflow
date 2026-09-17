ALTER TABLE tasks
ADD COLUMN address_text VARCHAR(500),
ADD COLUMN location_name VARCHAR(255),
ADD COLUMN place_id VARCHAR(255),
ADD COLUMN latitude NUMERIC(9, 6),
ADD COLUMN longitude NUMERIC(10, 6),
ADD COLUMN location_updated_at TIMESTAMPTZ;

ALTER TABLE tasks
ADD CONSTRAINT chk_tasks_location_coordinates CHECK (
  (latitude IS NULL AND longitude IS NULL)
  OR (
    latitude BETWEEN -90 AND 90
    AND longitude BETWEEN -180 AND 180
  )
),
ADD CONSTRAINT chk_tasks_location_address CHECK (
  address_text IS NOT NULL
  OR (
    location_name IS NULL
    AND place_id IS NULL
    AND latitude IS NULL
    AND longitude IS NULL
    AND location_updated_at IS NULL
  )
);

CREATE INDEX idx_tasks_board_location
ON tasks(board_id, latitude, longitude, id)
WHERE deleted_at IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

