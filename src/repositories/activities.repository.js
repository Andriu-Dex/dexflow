const pool = require('../config/database');

async function create(activity, database = pool) {
  const result = await database.query(
    `INSERT INTO board_activities (
       board_id, actor_id, target_user_id, invitation_id, task_id, action, metadata
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     RETURNING id, board_id, actor_id, target_user_id, invitation_id, task_id, action, metadata, created_at`,
    [
      activity.boardId,
      activity.actorId || null,
      activity.targetUserId || null,
      activity.invitationId || null,
      activity.taskId || activity.metadata?.task_id || null,
      activity.action,
      JSON.stringify(activity.metadata || {})
    ]
  );
  return result.rows[0];
}

module.exports = { create };
