async function seedBoardDefaults(userId, boardId, database) {
  await database.query(`
    INSERT INTO columns (user_id, board_id, name, color, is_done, position_order) VALUES
    ($1, $2, 'Tareas generales', '#e2445c', false, 0),
    ($1, $2, 'En espera', '#fdab3d', false, 1),
    ($1, $2, 'En proceso', '#00c875', false, 2),
    ($1, $2, 'Finalizado', '#579bfc', true, 3)
  `, [userId, boardId]);

  await database.query(`
    INSERT INTO subjects (user_id, board_id, name, color) VALUES
    ($1, $2, 'Materia 1', '#579bfc'),
    ($1, $2, 'Materia 2', '#00c875'),
    ($1, $2, 'Materia 3', '#fdab3d'),
    ($1, $2, 'Materia 4', '#a25ddc'),
    ($1, $2, 'Materia 5', '#ff5ac4')
  `, [userId, boardId]);

  await database.query(`
    INSERT INTO priorities (user_id, board_id, name, color, icon, level) VALUES
    ($1, $2, 'Baja', '#579bfc', '', 1),
    ($1, $2, 'Media', '#fdab3d', '', 2),
    ($1, $2, 'Alta', '#ff642e', '', 3),
    ($1, $2, 'Crítica', '#e2445c', '⚠', 4)
  `, [userId, boardId]);

  await database.query(
    'INSERT INTO user_settings (user_id, board_id) VALUES ($1, $2)',
    [userId, boardId]
  );
}

module.exports = {
  seedBoardDefaults
};
