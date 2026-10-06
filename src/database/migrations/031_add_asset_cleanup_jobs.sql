-- No board foreign key: these jobs must survive permanent board/card deletion.
CREATE TABLE asset_cleanup_jobs (
  id BIGSERIAL PRIMARY KEY,
  provider_key VARCHAR(500) NOT NULL UNIQUE,
  resource_type VARCHAR(30) NOT NULL,
  delivery_type VARCHAR(30) NOT NULL,
  not_before TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_until TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_asset_cleanup_due ON asset_cleanup_jobs(not_before, locked_until, id);
