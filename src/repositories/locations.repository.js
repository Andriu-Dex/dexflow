const pool = require('../config/database');

async function updateTaskLocation(boardId, taskId, location, database = pool) {
  const result = await database.query(
    `UPDATE tasks
     SET address_text = $1::varchar(500),
         location_name = $2,
         place_id = $3,
         latitude = $4,
         longitude = $5,
         location_updated_at = CASE
           WHEN $1::varchar(500) IS NULL THEN NULL
           ELSE CURRENT_TIMESTAMP
         END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $6 AND board_id = $7 AND deleted_at IS NULL
     RETURNING id, address_text, location_name, place_id, latitude, longitude, location_updated_at`,
    [
      location.address_text,
      location.location_name,
      location.place_id,
      location.latitude,
      location.longitude,
      taskId,
      boardId
    ]
  );
  return result.rows[0] || null;
}

module.exports = { updateTaskLocation };
