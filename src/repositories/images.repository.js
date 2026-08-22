const pool = require('../config/database');

async function findById(userId, id) {
  const result = await pool.query('SELECT * FROM images WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rows[0] || null;
}

async function findByTaskId(userId, taskId) {
  const result = await pool.query('SELECT * FROM images WHERE task_id = $1 AND user_id = $2 ORDER BY created_at DESC', [taskId, userId]);
  return result.rows;
}

async function create(userId, { task_id, cloudinary_asset_id, public_id, filename, secure_url, resource_type, type }) {
  const result = await pool.query(
    `INSERT INTO images (user_id, task_id, cloudinary_asset_id, public_id, filename, secure_url, resource_type, type) 
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [userId, task_id, cloudinary_asset_id, public_id, filename, secure_url, resource_type, type]
  );
  return result.rows[0];
}

async function deleteImage(userId, id) {
  const result = await pool.query('DELETE FROM images WHERE id = $1 AND user_id = $2 RETURNING public_id', [id, userId]);
  return result.rows[0]?.public_id || null;
}

module.exports = {
  findById,
  findByTaskId,
  create,
  deleteImage
};
