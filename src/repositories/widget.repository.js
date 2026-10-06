const pool = require('../config/database');

async function find(userId) {
  const result = await pool.query('SELECT images, effect, duration, intensity FROM user_widget_preferences WHERE user_id = $1', [userId]);
  return result.rows[0] || null;
}

async function save(userId, preferences) {
  const result = await pool.query(
    `INSERT INTO user_widget_preferences (user_id, images, effect, duration, intensity)
     VALUES ($1, $2::jsonb, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET images = EXCLUDED.images, effect = EXCLUDED.effect,
       duration = EXCLUDED.duration, intensity = EXCLUDED.intensity, updated_at = CURRENT_TIMESTAMP
     RETURNING images, effect, duration, intensity`,
    [userId, JSON.stringify(preferences.images), preferences.effect, preferences.duration, preferences.intensity]
  );
  return result.rows[0];
}

module.exports = { find, save };
