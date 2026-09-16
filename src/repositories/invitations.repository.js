const pool = require('../config/database');

const publicColumns = `
  bi.id,
  bi.board_id,
  bi.email,
  bi.delivery_method,
  bi.role,
  bi.status,
  bi.invited_by,
  bi.accepted_by,
  bi.expires_at,
  bi.accepted_at,
  bi.cancelled_at,
  bi.created_at,
  bi.updated_at
`;

const returningColumns = `
  id, board_id, email, delivery_method, role, status, invited_by, accepted_by, expires_at,
  accepted_at, cancelled_at, created_at, updated_at
`;

async function expirePending(boardId, database = pool) {
  await database.query(
    `UPDATE board_invitations
     SET status = 'expired', updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND status = 'pending' AND expires_at <= CURRENT_TIMESTAMP`,
    [boardId]
  );
}

async function findMemberByEmail(boardId, email, database = pool) {
  const result = await database.query(
    `SELECT bm.user_id, bm.role
     FROM board_members bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.board_id = $1 AND LOWER(u.email) = $2`,
    [boardId, email]
  );
  return result.rows[0] || null;
}

async function findPending(boardId, email, database = pool) {
  const result = await database.query(
    `SELECT ${publicColumns}
     FROM board_invitations bi
     WHERE bi.board_id = $1 AND bi.email = $2 AND bi.status = 'pending'`,
    [boardId, email]
  );
  return result.rows[0] || null;
}

async function create(invitation, database = pool) {
  const result = await database.query(
    `INSERT INTO board_invitations (
       board_id, email, delivery_method, role, token_hash, invited_by, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${returningColumns}`,
    [
      invitation.boardId,
      invitation.email || null,
      invitation.deliveryMethod,
      invitation.role,
      invitation.tokenHash,
      invitation.invitedBy,
      invitation.expiresAt
    ]
  );
  return result.rows[0];
}

async function list(boardId, limit, offset, database = pool) {
  const result = await database.query(
    `SELECT
       ${publicColumns},
       inviter.name AS inviter_name,
       accepter.name AS accepter_name
     FROM board_invitations bi
     JOIN users inviter ON inviter.id = bi.invited_by
     LEFT JOIN users accepter ON accepter.id = bi.accepted_by
     WHERE bi.board_id = $1
     ORDER BY bi.created_at DESC, bi.id DESC
     LIMIT $2 OFFSET $3`,
    [boardId, limit, offset]
  );
  return result.rows;
}

async function findForBoard(boardId, invitationId, database = pool) {
  const result = await database.query(
    `SELECT
       ${publicColumns},
       b.name AS board_name,
       inviter.name AS inviter_name
     FROM board_invitations bi
     JOIN boards b ON b.id = bi.board_id
     JOIN users inviter ON inviter.id = bi.invited_by
     WHERE bi.board_id = $1 AND bi.id = $2`,
    [boardId, invitationId]
  );
  return result.rows[0] || null;
}

async function rotate(invitationId, tokenHash, expiresAt, invitedBy, database = pool) {
  const result = await database.query(
    `UPDATE board_invitations
     SET token_hash = $1,
         expires_at = $2,
         invited_by = $3,
         status = 'pending',
         accepted_by = NULL,
         accepted_at = NULL,
         cancelled_at = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4 AND status IN ('pending', 'expired')
     RETURNING ${returningColumns}`,
    [tokenHash, expiresAt, invitedBy, invitationId]
  );
  return result.rows[0] || null;
}

async function cancel(boardId, invitationId, database = pool) {
  const result = await database.query(
    `UPDATE board_invitations
     SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE board_id = $1 AND id = $2 AND status IN ('pending', 'expired')
     RETURNING ${returningColumns}`,
    [boardId, invitationId]
  );
  return result.rows[0] || null;
}

async function markExpired(invitationId, database = pool) {
  await database.query(
    `UPDATE board_invitations
     SET status = 'expired', updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND status = 'pending'`,
    [invitationId]
  );
}

async function findByTokenHash(tokenHash, database = pool) {
  const result = await database.query(
    `SELECT
       ${publicColumns},
       b.name AS board_name,
       b.is_archived
     FROM board_invitations bi
     JOIN boards b ON b.id = bi.board_id
     WHERE bi.token_hash = $1
     FOR UPDATE OF bi`,
    [tokenHash]
  );
  return result.rows[0] || null;
}

async function addBoardMember(boardId, userId, role, database = pool) {
  await database.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (board_id, user_id) DO NOTHING`,
    [boardId, userId, role]
  );
}

async function markAccepted(invitationId, userId, database = pool) {
  const result = await database.query(
    `UPDATE board_invitations
     SET status = 'accepted',
         accepted_by = $1,
         accepted_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND status = 'pending'
     RETURNING ${returningColumns}`,
    [userId, invitationId]
  );
  return result.rows[0] || null;
}

module.exports = {
  expirePending,
  findMemberByEmail,
  findPending,
  create,
  list,
  findForBoard,
  rotate,
  cancel,
  markExpired,
  findByTokenHash,
  addBoardMember,
  markAccepted
};
