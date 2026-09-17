ALTER TABLE comments
ADD COLUMN source_author_name VARCHAR(100),
ADD COLUMN source_author_email VARCHAR(255),
ADD COLUMN source_created_at TIMESTAMPTZ;

ALTER TABLE comments
ADD CONSTRAINT chk_comments_source_author CHECK (
  source_author_email IS NULL OR source_author_name IS NOT NULL
);

CREATE TABLE board_portability_events (
  id BIGSERIAL PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  source_board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  result_board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  operation VARCHAR(20) NOT NULL CHECK (operation IN ('export', 'import')),
  status VARCHAR(20) NOT NULL CHECK (status IN ('succeeded', 'failed')),
  file_name VARCHAR(255),
  format_version VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_board_portability_events_actor_created
ON board_portability_events(actor_id, created_at DESC, id DESC);

CREATE INDEX idx_board_portability_events_source_board
ON board_portability_events(source_board_id, created_at DESC)
WHERE source_board_id IS NOT NULL;
