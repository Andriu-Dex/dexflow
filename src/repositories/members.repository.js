const pool = require('../config/database');

async function list(boardId, currentUserId, limit, offset, database = pool) {
  const result = await database.query(
    `SELECT
       bm.user_id,
       bm.role,
       bm.created_at,
       u.name,
       u.email,
       u.avatar_url,
       (bm.user_id = $2) AS is_current_user
     FROM board_members bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.board_id = $1
     ORDER BY
       CASE bm.role
         WHEN 'owner' THEN 1
         WHEN 'admin' THEN 2
         WHEN 'member' THEN 3
         ELSE 4
       END,
       LOWER(u.name),
       bm.user_id
     LIMIT $3 OFFSET $4`,
    [boardId, currentUserId, limit, offset]
  );
  return result.rows;
}

async function findBoardForUpdate(boardId, database) {
  const result = await database.query(
    `SELECT id, owner_id, is_archived
     FROM boards
     WHERE id = $1
     FOR UPDATE`,
    [boardId]
  );
  return result.rows[0] || null;
}

async function findByUser(boardId, userId, database = pool, { forUpdate = false } = {}) {
  const result = await database.query(
    `SELECT bm.board_id, bm.user_id, bm.role, bm.created_at, u.name, u.email, u.avatar_url
     FROM board_members bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.board_id = $1 AND bm.user_id = $2
     ${forUpdate ? 'FOR UPDATE OF bm' : ''}`,
    [boardId, userId]
  );
  return result.rows[0] || null;
}

async function findUsersForUpdate(boardId, userIds, database) {
  const result = await database.query(
    `SELECT bm.board_id, bm.user_id, bm.role, bm.created_at, u.name, u.email, u.avatar_url
     FROM board_members bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.board_id = $1 AND bm.user_id = ANY($2::int[])
     ORDER BY bm.user_id
     FOR UPDATE OF bm`,
    [boardId, [...new Set(userIds)].sort((left, right) => left - right)]
  );
  return result.rows;
}

async function findByIds(boardId, userIds, database = pool) {
  if (userIds.length === 0) return [];
  const result = await database.query(
    `SELECT bm.user_id, bm.role, u.name, u.email, u.avatar_url
     FROM board_members bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.board_id = $1 AND bm.user_id = ANY($2::int[])
     ORDER BY bm.user_id`,
    [boardId, userIds]
  );
  return result.rows;
}

async function updateRole(boardId, userId, role, database = pool) {
  const result = await database.query(
    `UPDATE board_members
     SET role = $1
     WHERE board_id = $2 AND user_id = $3
     RETURNING board_id, user_id, role, created_at`,
    [role, boardId, userId]
  );
  return result.rows[0] || null;
}

async function remove(boardId, userId, database = pool) {
  const result = await database.query(
    `DELETE FROM board_members
     WHERE board_id = $1 AND user_id = $2
     RETURNING board_id, user_id, role`,
    [boardId, userId]
  );
  return result.rows[0] || null;
}

async function updateOwner(boardId, ownerId, database = pool) {
  const result = await database.query(
    `UPDATE boards
     SET owner_id = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id, owner_id`,
    [ownerId, boardId]
  );
  return result.rows[0] || null;
}

module.exports = {
  list,
  findBoardForUpdate,
  findByUser,
  findUsersForUpdate,
  findByIds,
  updateRole,
  remove,
  updateOwner
};
