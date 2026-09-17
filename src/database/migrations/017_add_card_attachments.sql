CREATE TABLE attachments (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  task_id INTEGER NOT NULL,
  uploader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('file', 'external_link')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'ready', 'deleting')),
  display_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255),
  mime_type VARCHAR(255),
  extension VARCHAR(20),
  size_bytes BIGINT,
  provider VARCHAR(30),
  provider_asset_id VARCHAR(255),
  provider_key VARCHAR(500),
  resource_type VARCHAR(30),
  delivery_type VARCHAR(30),
  external_url TEXT,
  upload_token_hash VARCHAR(64),
  upload_expires_at TIMESTAMPTZ,
  cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  cleanup_after TIMESTAMPTZ,
  cleanup_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_attachments_id_task UNIQUE (id, task_id),
  CONSTRAINT fk_attachments_task_board
    FOREIGN KEY (task_id, board_id)
    REFERENCES tasks(id, board_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_attachments_provider_asset UNIQUE (provider_asset_id),
  CONSTRAINT uq_attachments_provider_key UNIQUE (provider_key),
  CONSTRAINT uq_attachments_upload_token UNIQUE (upload_token_hash),
  CONSTRAINT chk_attachments_file_metadata CHECK (
    kind <> 'file' OR (
      original_name IS NOT NULL
      AND mime_type IS NOT NULL
      AND extension IS NOT NULL
      AND size_bytes > 0
      AND provider = 'cloudinary'
      AND provider_key IS NOT NULL
      AND resource_type IS NOT NULL
      AND delivery_type = 'authenticated'
      AND (status <> 'pending' OR (
        upload_token_hash IS NOT NULL
        AND upload_expires_at IS NOT NULL
      ))
      AND (status <> 'ready' OR provider_asset_id IS NOT NULL)
      AND external_url IS NULL
    )
  ),
  CONSTRAINT chk_attachments_external_link CHECK (
    kind <> 'external_link' OR (
      status = 'ready'
      AND external_url IS NOT NULL
      AND provider IS NULL
      AND provider_key IS NULL
      AND size_bytes IS NULL
    )
  )
);

CREATE INDEX idx_attachments_card_created
ON attachments(board_id, task_id, created_at DESC, id DESC)
WHERE status = 'ready';

CREATE INDEX idx_attachments_board_quota
ON attachments(board_id, status, size_bytes)
WHERE kind = 'file';

CREATE INDEX idx_attachments_cleanup
ON attachments(status, cleanup_after, upload_expires_at)
WHERE status IN ('pending', 'deleting');

ALTER TABLE tasks
ADD COLUMN cover_attachment_id BIGINT REFERENCES attachments(id) ON DELETE SET NULL;
