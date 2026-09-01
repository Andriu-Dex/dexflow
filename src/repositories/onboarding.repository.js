const boardDefaultsRepository = require('./board-defaults.repository');

async function createPersonalBoard(user, database) {
  const workspaceResult = await database.query(
    `INSERT INTO workspaces (owner_id, name)
     VALUES ($1, $2)
     RETURNING id, owner_id, name`,
    [user.id, `Espacio de ${user.name}`.slice(0, 100)]
  );
  const workspace = workspaceResult.rows[0];

  await database.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [workspace.id, user.id]
  );

  const boardResult = await database.query(
    `INSERT INTO boards (workspace_id, owner_id, name, visibility, is_personal)
     VALUES ($1, $2, 'Tablero personal', 'private', TRUE)
     RETURNING id, workspace_id, owner_id, name`,
    [workspace.id, user.id]
  );
  const board = boardResult.rows[0];

  await database.query(
    `INSERT INTO board_members (board_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [board.id, user.id]
  );

  await boardDefaultsRepository.seedBoardDefaults(user.id, board.id, database);

  return { workspace, board };
}

module.exports = {
  createPersonalBoard
};
