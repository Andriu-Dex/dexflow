CREATE TABLE board_invitations (
  id SERIAL PRIMARY KEY,
  board_id INT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'cancelled', 'expired')),
  invited_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  accepted_by INT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (email = LOWER(email)),
  CHECK (
    (status = 'accepted' AND accepted_at IS NOT NULL AND accepted_by IS NOT NULL AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND accepted_at IS NULL AND accepted_by IS NULL)
    OR (status IN ('pending', 'expired') AND accepted_at IS NULL AND accepted_by IS NULL AND cancelled_at IS NULL)
  )
);

CREATE UNIQUE INDEX uq_board_invitations_pending_email
ON board_invitations(board_id, email)
WHERE status = 'pending';

CREATE INDEX idx_board_invitations_board_status
ON board_invitations(board_id, status, created_at DESC);

CREATE INDEX idx_board_invitations_invited_by
ON board_invitations(invited_by);
