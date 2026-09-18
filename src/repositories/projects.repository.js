const pool = require('../config/database');

async function getSettings(boardId, database = pool) {
  const result = await database.query(
    `SELECT settings.board_id, settings.project_name, settings.organization,
       settings.course, settings.group_name, settings.methodology,
       settings.project_start, settings.project_end, settings.currency,
       settings.timezone, settings.work_days, settings.hours_per_workday,
       settings.weekends_non_working, settings.status_snapshot_date,
       settings.status_snapshot_purpose, settings.project_manager_participant_id,
       settings.reviewer_participant_id, settings.source_format,
       settings.source_version, settings.updated_at,
       manager.display_name AS project_manager_name,
       reviewer.display_name AS reviewer_name
     FROM board_project_settings AS settings
     LEFT JOIN project_participants AS manager
       ON manager.id = settings.project_manager_participant_id
       AND manager.board_id = settings.board_id
     LEFT JOIN project_participants AS reviewer
       ON reviewer.id = settings.reviewer_participant_id
       AND reviewer.board_id = settings.board_id
     WHERE settings.board_id = $1`,
    [boardId]
  );
  return result.rows[0] || null;
}

async function listParticipants(boardId, limit, offset, database = pool) {
  const result = await database.query(
    `SELECT participant.id, participant.source_external_id, participant.linked_user_id,
       participant.display_name, participant.email, participant.project_role,
       participant.created_at, linked_user.avatar_url,
       COUNT(assignment.task_id)::int AS assignment_count,
       COUNT(assignment.task_id) FILTER (WHERE assignment.responsibility = 'owner')::int AS owner_count,
       COUNT(assignment.task_id) FILTER (WHERE assignment.responsibility = 'support')::int AS support_count,
       COUNT(assignment.task_id) FILTER (WHERE assignment.responsibility = 'reviewer')::int AS reviewer_count
     FROM project_participants AS participant
     LEFT JOIN users AS linked_user ON linked_user.id = participant.linked_user_id
     LEFT JOIN card_project_participants AS assignment
       ON assignment.participant_id = participant.id
       AND assignment.board_id = participant.board_id
     WHERE participant.board_id = $1
     GROUP BY participant.id, linked_user.avatar_url
     ORDER BY LOWER(participant.display_name), participant.id
     LIMIT $2 OFFSET $3`,
    [boardId, limit, offset]
  );
  return result.rows;
}

async function findParticipantIds(boardId, participantIds, database = pool) {
  if (participantIds.length === 0) return [];
  const result = await database.query(
    `SELECT id FROM project_participants
     WHERE board_id = $1 AND id = ANY($2::bigint[])
     ORDER BY id`,
    [boardId, participantIds]
  );
  return result.rows.map((row) => String(row.id));
}

async function upsertSettings(boardId, userId, settings, database = pool) {
  const result = await database.query(
    `INSERT INTO board_project_settings (
       board_id, project_name, organization, course, group_name, methodology,
       project_start, project_end, currency, timezone, work_days,
       hours_per_workday, weekends_non_working, status_snapshot_date,
       status_snapshot_purpose, project_manager_participant_id,
       reviewer_participant_id, updated_by
     ) VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10, $11::jsonb,
       $12, $13, $14, $15, $16,
       $17, $18
     )
     ON CONFLICT (board_id) DO UPDATE SET
       project_name = EXCLUDED.project_name,
       organization = EXCLUDED.organization,
       course = EXCLUDED.course,
       group_name = EXCLUDED.group_name,
       methodology = EXCLUDED.methodology,
       project_start = EXCLUDED.project_start,
       project_end = EXCLUDED.project_end,
       currency = EXCLUDED.currency,
       timezone = EXCLUDED.timezone,
       work_days = EXCLUDED.work_days,
       hours_per_workday = EXCLUDED.hours_per_workday,
       weekends_non_working = EXCLUDED.weekends_non_working,
       status_snapshot_date = EXCLUDED.status_snapshot_date,
       status_snapshot_purpose = EXCLUDED.status_snapshot_purpose,
       project_manager_participant_id = EXCLUDED.project_manager_participant_id,
       reviewer_participant_id = EXCLUDED.reviewer_participant_id,
       updated_by = EXCLUDED.updated_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING board_id, project_name, organization, course, group_name,
       methodology, project_start, project_end, currency, timezone, work_days,
       hours_per_workday, weekends_non_working, status_snapshot_date,
       status_snapshot_purpose, project_manager_participant_id,
       reviewer_participant_id, source_format, source_version, updated_at`,
    [
      boardId,
      settings.project_name,
      settings.organization,
      settings.course,
      settings.group_name,
      settings.methodology,
      settings.project_start,
      settings.project_end,
      settings.currency,
      settings.timezone,
      JSON.stringify(settings.work_days),
      settings.hours_per_workday,
      settings.weekends_non_working,
      settings.status_snapshot_date,
      settings.status_snapshot_purpose,
      settings.project_manager_participant_id,
      settings.reviewer_participant_id,
      userId
    ]
  );
  return result.rows[0];
}

module.exports = {
  getSettings,
  listParticipants,
  findParticipantIds,
  upsertSettings
};
