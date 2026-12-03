const pool = require('../config/database');

async function findForUser(userId, boardId) {
  const [settingsResult, rulesResult] = await Promise.all([
    pool.query(
      `SELECT background_type, background_value, background_opacity, custom_image_url,
              background_x, background_y, background_zoom, color_rules_enabled, last_view, updated_at
       FROM user_settings
       WHERE user_id = $1 AND board_id = $2`,
      [userId, boardId]
    ),
    pool.query(
      `SELECT id, target, column_name, value_text, color
       FROM color_rules
       WHERE user_id = $1 AND board_id = $2
       ORDER BY id ASC`,
      [userId, boardId]
    )
  ]);

  return {
    preferences: settingsResult.rows[0] || null,
    color_rules: rulesResult.rows
  };
}

async function upsert(userId, boardId, settings) {
  const result = await pool.query(
    `INSERT INTO user_settings (
       user_id, board_id, background_type, background_value, background_opacity,
       custom_image_url, color_rules_enabled, last_view, background_x, background_y, background_zoom
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9,50), COALESCE($10,50), COALESCE($11,100))
     ON CONFLICT (board_id, user_id) DO UPDATE SET
       background_type = EXCLUDED.background_type,
       background_value = EXCLUDED.background_value,
       background_opacity = EXCLUDED.background_opacity,
       custom_image_url = EXCLUDED.custom_image_url,
       background_x = COALESCE($9, user_settings.background_x),
       background_y = COALESCE($10, user_settings.background_y),
       background_zoom = COALESCE($11, user_settings.background_zoom),
       color_rules_enabled = EXCLUDED.color_rules_enabled,
       last_view = EXCLUDED.last_view,
       updated_at = CURRENT_TIMESTAMP
     RETURNING background_type, background_value, background_opacity, custom_image_url,
               background_x, background_y, background_zoom, color_rules_enabled, last_view, updated_at`,
    [
      userId,
      boardId,
      settings.background_type,
      settings.background_value ?? null,
      settings.background_opacity,
      settings.custom_image_url ?? null,
      settings.color_rules_enabled,
      settings.last_view || 'table', settings.background_x, settings.background_y, settings.background_zoom
    ]
  );
  return result.rows[0];
}

async function replaceColorRules(userId, boardId, rules) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(
      'DELETE FROM color_rules WHERE user_id = $1 AND board_id = $2',
      [userId, boardId]
    );

    const savedRules = [];
    for (const rule of rules) {
      const result = await client.query(
        `INSERT INTO color_rules (user_id, board_id, target, column_name, value_text, color)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, target, column_name, value_text, color`,
        [userId, boardId, rule.target, rule.column_name, rule.value_text, rule.color]
      );
      savedRules.push(result.rows[0]);
    }

    await client.query('COMMIT');
    return savedRules;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  findForUser,
  upsert,
  replaceColorRules
};
