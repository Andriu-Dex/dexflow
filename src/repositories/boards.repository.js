const pool = require('../config/database');
const boardDefaultsRepository = require('./board-defaults.repository');
const assetCleanupRepository = require('./asset-cleanup.repository');
const { ValidationError } = require('../errors/AppError');

async function removeOwnedBoard(userId, boardId, confirmationName) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const board = (await client.query('SELECT id, name FROM boards WHERE id = $1 AND owner_id = $2 FOR UPDATE', [boardId, userId])).rows[0];
    if (!board) { await client.query('ROLLBACK'); return false; }
    if (board.name !== confirmationName) throw new ValidationError('Escribe el nombre exacto del tablero para eliminarlo.');
    await assetCleanupRepository.queueCardAssets(client, boardId);
    await client.query('DELETE FROM boards WHERE id = $1', [boardId]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

async function findAllForUser(userId, limit, offset, archived = 'all') {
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
      wm.role AS workspace_role,
      w.name AS workspace_name
    FROM board_members bm
    JOIN boards b ON b.id = bm.board_id
    JOIN workspaces w ON w.id = b.workspace_id
    LEFT JOIN workspace_members wm ON wm.workspace_id = b.workspace_id AND wm.user_id = $1
    WHERE bm.user_id = $1 AND ($4::text = 'all' OR b.is_archived = ($4 = 'archived'))
    ORDER BY b.is_archived ASC, b.updated_at DESC, b.id DESC
    LIMIT $2 OFFSET $3
  `, [userId, limit, offset, archived]);
  return result.rows;
}

async function findCreationWorkspace(userId) {
  const result = await pool.query(`SELECT workspace_id, role AS workspace_role FROM workspace_members
    WHERE user_id = $1 AND role IN ('owner', 'admin') ORDER BY workspace_id LIMIT 1`, [userId]);
  return result.rows[0] || null;
}

async function findAccess(userId, boardId) {
  const result = await pool.query(`
    SELECT
      b.id,
      b.subject_label,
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
      wm.role AS workspace_role,
      w.name AS workspace_name
    FROM boards b
    JOIN board_members bm ON bm.board_id = b.id AND bm.user_id = $1
    JOIN workspaces w ON w.id = b.workspace_id
    LEFT JOIN workspace_members wm ON wm.workspace_id = b.workspace_id AND wm.user_id = $1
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

async function update(boardId, data) {
  const result = await pool.query(
    `UPDATE boards
     SET name = $1, description = $2, visibility = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [data.name, data.description, data.visibility, boardId]
  );
  return result.rows[0] || null;
}

async function setArchived(boardId, isArchived) {
  const result = await pool.query(
    `UPDATE boards
     SET is_archived = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING *`,
    [isArchived, boardId]
  );
  return result.rows[0] || null;
}

async function duplicate(userId, sourceBoardId, data, database = pool) {
  const client = await database.connect();

  try {
    await client.query('BEGIN');
    const sourceResult = await client.query(
      'SELECT * FROM boards WHERE id = $1 FOR SHARE',
      [sourceBoardId]
    );
    if (sourceResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const sourceBoard = sourceResult.rows[0];
    const workspaceAccessResult = await client.query(
      `SELECT role
       FROM workspace_members
       WHERE workspace_id = $1 AND user_id = $2 AND role IN ('owner', 'admin')
       FOR SHARE`,
      [sourceBoard.workspace_id, userId]
    );
    if (workspaceAccessResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const boardResult = await client.query(
      `INSERT INTO boards (workspace_id, owner_id, name, description, visibility)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [sourceBoard.workspace_id, userId, data.name, sourceBoard.description, sourceBoard.visibility]
    );
    const board = boardResult.rows[0];
    await client.query('UPDATE boards SET subject_label = $1 WHERE id = $2', [sourceBoard.subject_label || 'Materia', board.id]);
    await client.query(
      `INSERT INTO board_members (board_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [board.id, userId]
    );

    const columnMap = new Map();
    const columnsResult = await client.query(
      'SELECT * FROM columns WHERE board_id = $1 ORDER BY position_order ASC, id ASC',
      [sourceBoardId]
    );
    for (const column of columnsResult.rows) {
      const result = await client.query(
        `INSERT INTO columns (user_id, board_id, name, color, is_done, position_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [userId, board.id, column.name, column.color, column.is_done, column.position_order]
      );
      columnMap.set(column.id, result.rows[0].id);
    }

    const subjectMap = new Map();
    const subjectsResult = await client.query(
      'SELECT * FROM subjects WHERE board_id = $1 ORDER BY id ASC',
      [sourceBoardId]
    );
    for (const subject of subjectsResult.rows) {
      const result = await client.query(
        `INSERT INTO subjects (user_id, board_id, name, color)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [userId, board.id, subject.name, subject.color]
      );
      subjectMap.set(subject.id, result.rows[0].id);
    }

    const priorityMap = new Map();
    const prioritiesResult = await client.query(
      'SELECT * FROM priorities WHERE board_id = $1 ORDER BY id ASC',
      [sourceBoardId]
    );
    for (const priority of prioritiesResult.rows) {
      const result = await client.query(
        `INSERT INTO priorities (user_id, board_id, name, color, icon, level)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [userId, board.id, priority.name, priority.color, priority.icon, priority.level]
      );
      priorityMap.set(priority.id, result.rows[0].id);
    }

    const labelMap = new Map();
    const labelsResult = await client.query(
      'SELECT * FROM labels WHERE board_id = $1 ORDER BY id ASC',
      [sourceBoardId]
    );
    for (const label of labelsResult.rows) {
      const result = await client.query(
        `INSERT INTO labels (board_id, created_by, name, color)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [board.id, userId, label.name, label.color]
      );
      labelMap.set(label.id, result.rows[0].id);
    }

    const settingsResult = await client.query(
      'SELECT * FROM user_settings WHERE board_id = $1 AND user_id = $2',
      [sourceBoardId, userId]
    );
    const settings = settingsResult.rows[0];
    await client.query(
      `INSERT INTO user_settings (
         user_id, board_id, background_type, background_value, background_opacity,
         custom_image_url, color_rules_enabled, last_view, background_x, background_y, background_zoom
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        userId,
        board.id,
        settings?.background_type || 'default',
        settings?.background_value || null,
        settings?.background_opacity ?? 85,
        settings?.custom_image_url || null,
        settings?.color_rules_enabled || false,
        settings?.last_view || 'table', settings?.background_x ?? 50, settings?.background_y ?? 50, settings?.background_zoom ?? 100
      ]
    );

    const rulesResult = await client.query(
      'SELECT * FROM color_rules WHERE board_id = $1 AND user_id = $2 ORDER BY id ASC',
      [sourceBoardId, userId]
    );
    for (const rule of rulesResult.rows) {
      await client.query(
        `INSERT INTO color_rules (user_id, board_id, target, column_name, value_text, color)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, board.id, rule.target, rule.column_name, rule.value_text, rule.color]
      );
    }

    if (data.include_cards) {
      const tasksResult = await client.query(
        `SELECT * FROM tasks
         WHERE board_id = $1 AND deleted_at IS NULL
         ORDER BY column_id ASC, position_order ASC, id ASC`,
        [sourceBoardId]
      );
      const taskIds = tasksResult.rows.map((task) => task.id);
      const checklistsResult = taskIds.length === 0
        ? { rows: [] }
        : await client.query(
          `SELECT * FROM checklists
           WHERE task_id = ANY($1::int[])
           ORDER BY task_id ASC, position_order ASC, id ASC`,
          [taskIds]
        );
      const checklistIds = checklistsResult.rows.map((checklist) => checklist.id);
      const checklistItemsResult = checklistIds.length === 0
        ? { rows: [] }
        : await client.query(
          `SELECT * FROM checklist_items
           WHERE checklist_id = ANY($1::int[])
           ORDER BY checklist_id ASC, position_order ASC, id ASC`,
          [checklistIds]
        );
      const cardLabelsResult = taskIds.length === 0
        ? { rows: [] }
        : await client.query(
          `SELECT task_id, label_id
           FROM card_labels
           WHERE task_id = ANY($1::int[])
           ORDER BY task_id, label_id`,
          [taskIds]
        );
      const checklistsByTask = new Map();
      for (const checklist of checklistsResult.rows) {
        const checklists = checklistsByTask.get(checklist.task_id) || [];
        checklists.push(checklist);
        checklistsByTask.set(checklist.task_id, checklists);
      }
      const itemsByChecklist = new Map();
      for (const item of checklistItemsResult.rows) {
        const items = itemsByChecklist.get(item.checklist_id) || [];
        items.push(item);
        itemsByChecklist.set(item.checklist_id, items);
      }
      const labelsByTask = new Map();
      for (const cardLabel of cardLabelsResult.rows) {
        const labelIds = labelsByTask.get(cardLabel.task_id) || [];
        labelIds.push(cardLabel.label_id);
        labelsByTask.set(cardLabel.task_id, labelIds);
      }

      for (const task of tasksResult.rows) {
        const taskResult = await client.query(
          `INSERT INTO tasks (
             user_id, board_id, name, notes, due_date, assignee, column_id,
             subject_id, priority_id, position_order, description, start_at, due_at,
             timezone, reminder_minutes_before, completed_at, cover_color, address_text,
             location_name, place_id, latitude, longitude, location_updated_at
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
             $14, $15, $16, $17, $18, $19, $20, $21, $22, $23
           )
           RETURNING id`,
          [
            userId,
            board.id,
            task.name,
            task.notes,
            task.due_date,
            task.assignee,
            columnMap.get(task.column_id),
            task.subject_id ? subjectMap.get(task.subject_id) || null : null,
            task.priority_id ? priorityMap.get(task.priority_id) || null : null,
            task.position_order,
            task.description,
            task.start_at,
            task.due_at,
            task.timezone,
            task.reminder_minutes_before,
            task.completed_at,
            task.cover_color,
            task.address_text,
            task.location_name,
            task.place_id,
            task.latitude,
            task.longitude,
            task.location_updated_at
          ]
        );

        for (const checklist of checklistsByTask.get(task.id) || []) {
          const checklistResult = await client.query(
            `INSERT INTO checklists (
               board_id, task_id, title, position_order, created_by
             )
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [board.id, taskResult.rows[0].id, checklist.title, checklist.position_order, userId]
          );
          for (const item of itemsByChecklist.get(checklist.id) || []) {
            await client.query(
              `INSERT INTO checklist_items (
                 checklist_id, board_id, title, is_completed, position_order,
                 assignee_id, due_at, created_by
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                checklistResult.rows[0].id,
                board.id,
                item.title,
                item.is_completed,
                item.position_order,
                item.assignee_id === userId ? userId : null,
                item.due_at,
                userId
              ]
            );
          }
        }
        const copiedLabelIds = (labelsByTask.get(task.id) || [])
          .map((labelId) => labelMap.get(labelId))
          .filter(Boolean);
        if (copiedLabelIds.length > 0) {
          await client.query(
            `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
             SELECT $1, $2, label_id, $3
             FROM UNNEST($4::int[]) AS label_id`,
            [taskResult.rows[0].id, board.id, userId, copiedLabelIds]
          );
        }
      }
    }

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
  removeOwnedBoard,
  findCreationWorkspace,
  findAllForUser,
  findAccess,
  create,
  update,
  setArchived,
  duplicate
};
