ALTER TABLE boards ADD COLUMN subject_label VARCHAR(50) NOT NULL DEFAULT 'Materia';

CREATE TABLE user_widget_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  images JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(images) = 'array'),
  effect VARCHAR(10) NOT NULL DEFAULT 'bounce' CHECK (effect IN ('bounce', 'fall', 'spin', 'slide')),
  duration NUMERIC(3,1) NOT NULL DEFAULT 1.5 CHECK (duration BETWEEN 0.8 AND 3),
  intensity INTEGER NOT NULL DEFAULT 1 CHECK (intensity BETWEEN 1 AND 5),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
