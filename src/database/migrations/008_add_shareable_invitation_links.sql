ALTER TABLE board_invitations
ALTER COLUMN email DROP NOT NULL;

ALTER TABLE board_invitations
ADD COLUMN delivery_method VARCHAR(20) NOT NULL DEFAULT 'email'
  CHECK (delivery_method IN ('email', 'link'));

ALTER TABLE board_invitations
ADD CONSTRAINT chk_board_invitations_delivery_target
CHECK (
  (delivery_method = 'email' AND email IS NOT NULL)
  OR (delivery_method = 'link' AND email IS NULL)
);
