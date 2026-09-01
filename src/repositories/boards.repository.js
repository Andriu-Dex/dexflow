const pool = require('../config/database');
const boardDefaultsRepository = require('./board-defaults.repository');

async function findAllForUser(userId, limit, offset) {
  const result = await pool.query(`
    SELECT
      b.id,
      b.workspace_id,
      b.owner_id,
      b.name,
      b.description,
      b.visibility,
      b.is_archived,
      b.is_personal,
      b.created_at,
      b.updated_at,
      bm.role,
      w.name AS workspace_name
    FROM board_members bm
    JOIN boards b ON b.id = bm.board_id
    JOIN workspaces w ON w.id = b.workspace_id
    WHERE bm.user_id = $1
    ORDER BY b.is_archived ASC, b.updated_at DESC, b.id DESC
    LIMIT $2 OFFSET $3
  `, [userId, limit, offset]);
  return result.rows;
}

async function findAccess(userId, boardId) {
  const result = await pool.query(`
    SELECT
      b.id,
      b.workspace_id,
      b.owner_id,
      b.name,
      b.description,
      b.visibility,
      b.is_archived,
      b.is_personal,
      b.created_at,
      b.updated_at,
      bm.role,
      w.name AS workspace_name
    FROM boards b
    JOIN board_members bm ON bm.board_id = b.id AND bm.user_id = $1
    JOIN workspaces w ON w.id = b.workspace_id
    WHERE b.id = $2
  `, [userId, boardId]);
  return result.rows[0] || null;
}

async function create(userId, data, database = pool) {
  const client = await database.connect();

  try {
    await client.query('BEGIN');
    const result = await client.query(`
      INSERT INTO boards (workspace_id, owner_id, name, description, visibility)
      SELECT wm.workspace_id, $1, $3, $4, $5
      FROM workspace_members wm
      WHERE wm.workspace_id = $2
        AND wm.user_id = $1
        AND wm.role IN ('owner', 'admin')
      RETURNING *
    `, [userId, data.workspace_id, data.name, data.description || '', data.visibility]);

    if (result.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const board = result.rows[0];
    await client.query(
      `INSERT INTO board_members (board_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [board.id, userId]
    );
    await boardDefaultsRepository.seedBoardDefaults(userId, board.id, client);
    await client.query('COMMIT');
    return { ...board, role: 'owner' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  findAllForUser,
  findAccess,
  create
};
