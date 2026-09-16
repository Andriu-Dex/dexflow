CREATE TABLE board_activities (
  id BIGSERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  invitation_id INTEGER REFERENCES board_invitations(id) ON DELETE SET NULL,
  action VARCHAR(64) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_board_activities_metadata_object
    CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX idx_board_activities_board_created
ON board_activities(board_id, created_at DESC, id DESC);

CREATE INDEX idx_board_activities_actor
ON board_activities(actor_id)
WHERE actor_id IS NOT NULL;

CREATE INDEX idx_board_activities_target_user
ON board_activities(target_user_id)
WHERE target_user_id IS NOT NULL;
