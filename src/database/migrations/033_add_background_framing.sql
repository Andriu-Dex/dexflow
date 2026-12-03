ALTER TABLE user_settings
  ADD COLUMN background_x smallint NOT NULL DEFAULT 50 CHECK (background_x BETWEEN 0 AND 100),
  ADD COLUMN background_y smallint NOT NULL DEFAULT 50 CHECK (background_y BETWEEN 0 AND 100),
  ADD COLUMN background_zoom smallint NOT NULL DEFAULT 100 CHECK (background_zoom BETWEEN 100 AND 300);
