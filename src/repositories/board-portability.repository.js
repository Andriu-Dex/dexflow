const pool = require('../config/database');

async function getExportData(boardId, userId, database = pool) {
  const client = await database.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const boardResult = await client.query(
      `SELECT board.*
       FROM boards AS board
       JOIN board_members AS membership
         ON membership.board_id = board.id AND membership.user_id = $2
       WHERE board.id = $1`,
      [boardId, userId]
    );
    if (boardResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const columns = await client.query(
      'SELECT * FROM columns WHERE board_id = $1 ORDER BY position_order, id',
      [boardId]
    );
    const subjects = await client.query(
      'SELECT * FROM subjects WHERE board_id = $1 ORDER BY LOWER(name), id',
      [boardId]
    );
    const priorities = await client.query(
      'SELECT * FROM priorities WHERE board_id = $1 ORDER BY level DESC, LOWER(name), id',
      [boardId]
    );
    const labels = await client.query(
      'SELECT * FROM labels WHERE board_id = $1 ORDER BY LOWER(name), id',
      [boardId]
    );
    const members = await client.query(
      `SELECT board_member.user_id, user_account.name, user_account.email
       FROM board_members AS board_member
       JOIN users AS user_account ON user_account.id = board_member.user_id
       WHERE board_member.board_id = $1
       ORDER BY LOWER(user_account.email), board_member.user_id`,
      [boardId]
    );
    const settings = await client.query(
      `SELECT * FROM user_settings
       WHERE board_id = $1 AND user_id = $2`,
      [boardId, userId]
    );
    const colorRules = await client.query(
      `SELECT target, column_name, value_text, color
       FROM color_rules
       WHERE board_id = $1 AND user_id = $2
       ORDER BY target, column_name, value_text, id`,
      [boardId, userId]
    );
    const tasks = await client.query(
      `SELECT task.*
       FROM tasks AS task
       JOIN columns AS board_column
         ON board_column.id = task.column_id AND board_column.board_id = task.board_id
       WHERE task.board_id = $1
       ORDER BY board_column.position_order, board_column.id,
         (task.deleted_at IS NOT NULL), task.position_order, task.id`,
      [boardId]
    );
    const cardMembers = await client.query(
      `SELECT card_member.task_id, card_member.user_id
       FROM card_members AS card_member
       WHERE card_member.board_id = $1
       ORDER BY card_member.task_id, card_member.user_id`,
      [boardId]
    );
    const cardLabels = await client.query(
      `SELECT task_id, label_id
       FROM card_labels
       WHERE board_id = $1
       ORDER BY task_id, label_id`,
      [boardId]
    );
    const checklists = await client.query(
      `SELECT * FROM checklists
       WHERE board_id = $1
       ORDER BY task_id, position_order, id`,
      [boardId]
    );
    const checklistItems = await client.query(
      `SELECT checklist_item.*, assigned_user.name AS assignee_name,
         assigned_user.email AS assignee_email
       FROM checklist_items AS checklist_item
       LEFT JOIN users AS assigned_user ON assigned_user.id = checklist_item.assignee_id
       WHERE checklist_item.board_id = $1
       ORDER BY checklist_item.checklist_id, checklist_item.position_order, checklist_item.id`,
      [boardId]
    );
    const attachments = await client.query(
      `SELECT id, task_id, kind, display_name, mime_type, size_bytes, external_url, created_at
       FROM attachments
       WHERE board_id = $1 AND status = 'ready'
       ORDER BY task_id, created_at, id`,
      [boardId]
    );
    const comments = await client.query(
      `SELECT comment.id, comment.task_id, comment.content, comment.author_id,
         comment.created_at, comment.updated_at, comment.source_author_name,
         comment.source_author_email, comment.source_created_at,
         author.name AS author_name, author.email AS author_email
       FROM comments AS comment
       LEFT JOIN users AS author ON author.id = comment.author_id
       WHERE comment.board_id = $1 AND comment.deleted_at IS NULL
       ORDER BY comment.task_id, comment.created_at, comment.id`,
      [boardId]
    );
    const commentMentions = await client.query(
      `SELECT mention.comment_id, mention.mentioned_user_id
       FROM comment_mentions AS mention
       WHERE mention.board_id = $1
       ORDER BY mention.comment_id, mention.mentioned_user_id`,
      [boardId]
    );
    await client.query('COMMIT');
    return {
      board: boardResult.rows[0],
      columns: columns.rows,
      subjects: subjects.rows,
      priorities: priorities.rows,
      labels: labels.rows,
      members: members.rows,
      settings: settings.rows[0] || null,
      colorRules: colorRules.rows,
      tasks: tasks.rows,
      cardMembers: cardMembers.rows,
      cardLabels: cardLabels.rows,
      checklists: checklists.rows,
      checklistItems: checklistItems.rows,
      attachments: attachments.rows,
      comments: comments.rows,
      commentMentions: commentMentions.rows
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getWorkspaceImportContext(userId, workspaceId, memberEmails, database = pool) {
  const accessResult = await database.query(
    `SELECT workspace.id, workspace.name, workspace_member.role
     FROM workspaces AS workspace
     JOIN workspace_members AS workspace_member
       ON workspace_member.workspace_id = workspace.id
       AND workspace_member.user_id = $1
       AND workspace_member.role IN ('owner', 'admin')
     WHERE workspace.id = $2`,
    [userId, workspaceId]
  );
  if (accessResult.rowCount === 0) return null;
  const normalizedEmails = [...new Set(
    memberEmails.filter((email) => typeof email === 'string' && email).map((email) => email.toLowerCase())
  )];
  const usersResult = normalizedEmails.length === 0
    ? { rows: [] }
    : await database.query(
      `SELECT user_account.id, user_account.name, LOWER(user_account.email) AS email
       FROM workspace_members AS workspace_member
       JOIN users AS user_account ON user_account.id = workspace_member.user_id
       WHERE workspace_member.workspace_id = $1
         AND LOWER(user_account.email) = ANY($2::text[])
       ORDER BY LOWER(user_account.email), user_account.id`,
      [workspaceId, normalizedEmails]
    );
  return { workspace: accessResult.rows[0], users: usersResult.rows };
}

async function findAvailableBoardName(workspaceId, requestedName, database = pool) {
  const result = await database.query(
    'SELECT name FROM boards WHERE workspace_id = $1',
    [workspaceId]
  );
  const names = new Set(result.rows.map((row) => row.name.toLocaleLowerCase('es')));
  if (!names.has(requestedName.toLocaleLowerCase('es'))) return requestedName;
  const suffix = ' (importado)';
  const baseName = requestedName.slice(0, 100 - suffix.length);
  const firstCandidate = `${baseName}${suffix}`;
  if (!names.has(firstCandidate.toLocaleLowerCase('es'))) return firstCandidate;
  for (let number = 2; number <= 9999; number += 1) {
    const numberedSuffix = ` (importado ${number})`;
    const candidate = `${requestedName.slice(0, 100 - numberedSuffix.length)}${numberedSuffix}`;
    if (!names.has(candidate.toLocaleLowerCase('es'))) return candidate;
  }
  const fallbackSuffix = ` (importado ${Date.now()})`;
  return `${requestedName.slice(0, 100 - fallbackSuffix.length)}${fallbackSuffix}`;
}

async function createImportedBoard(userId, workspaceId, document, auditMetadata, database = pool) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('board_import_workspace'), $1)",
      [workspaceId]
    );
    const context = await getWorkspaceImportContext(
      userId,
      workspaceId,
      document.board.members.map((member) => member.email),
      client
    );
    if (!context) {
      await client.query('ROLLBACK');
      return null;
    }

    const boardName = await findAvailableBoardName(workspaceId, document.board.name, client);
    const boardResult = await client.query(
      `INSERT INTO boards (workspace_id, owner_id, name, description, visibility)
       VALUES ($1, $2, $3, $4, 'private')
       RETURNING *`,
      [workspaceId, userId, boardName, document.board.description]
    );
    const board = boardResult.rows[0];
    await client.query('UPDATE boards SET subject_label = $1 WHERE id = $2', [document.board.settings.subjectLabel || 'Materia', board.id]);
    await client.query(
      `INSERT INTO board_members (board_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [board.id, userId]
    );

    const usersByEmail = new Map(context.users.map((user) => [user.email, user]));
    const memberIdMap = new Map();
    for (const member of document.board.members) {
      if (!member.email) continue;
      const matchedUser = usersByEmail.get(member.email.toLowerCase());
      if (!matchedUser) continue;
      memberIdMap.set(member.externalId, matchedUser.id);
      if (matchedUser.id !== userId) {
        await client.query(
          `INSERT INTO board_members (board_id, user_id, role)
           VALUES ($1, $2, 'member')
           ON CONFLICT (board_id, user_id) DO NOTHING`,
          [board.id, matchedUser.id]
        );
      }
    }

    const projectParticipantIdMap = new Map();
    const customFieldIdMap = new Map();
    const customFieldTypeMap = new Map();
    const sprintIdMap = new Map();
    const resourceIdMap = new Map();
    const projectReferences = auditMetadata.projectReferences || null;
    if (projectReferences) {
      for (const participant of projectReferences.participants) {
        const participantResult = await client.query(
          `INSERT INTO project_participants (
             board_id, source_external_id, linked_user_id, display_name, email, project_role
           )
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [
            board.id,
            participant.externalId,
            participant.nativeMemberReferenceId
              ? memberIdMap.get(participant.nativeMemberReferenceId) || null
              : null,
            participant.displayName,
            participant.email,
            participant.projectRole
          ]
        );
        projectParticipantIdMap.set(participant.externalId, participantResult.rows[0].id);
      }
      if (projectReferences.settings) {
        const settings = projectReferences.settings;
        await client.query(
          `INSERT INTO board_project_settings (
             board_id, project_name, organization, course, group_name, methodology,
             project_start, project_end, currency, timezone, work_days,
             hours_per_workday, weekends_non_working, status_snapshot_date,
             status_snapshot_purpose, project_manager_participant_id,
             reviewer_participant_id, source_format, source_version, updated_by
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11::jsonb,
             $12, $13, $14, $15, $16,
             $17, $18, $19, $20
           )`,
          [
            board.id,
            settings.projectName,
            settings.organization,
            settings.course,
            settings.groupName,
            settings.methodology,
            settings.projectStart,
            settings.projectEnd,
            settings.currency,
            settings.timezone,
            JSON.stringify(settings.workDays),
            settings.hoursPerWorkday,
            settings.weekendsNonWorking,
            settings.statusSnapshotDate,
            settings.statusSnapshotPurpose,
            projectParticipantIdMap.get(settings.projectManagerParticipantExternalId) || null,
            projectParticipantIdMap.get(settings.reviewerParticipantExternalId) || null,
            settings.sourceFormat,
            settings.sourceVersion,
            userId
          ]
        );
      }
      for (const field of projectReferences.customFields || []) {
        const fieldResult = await client.query(
          `INSERT INTO custom_field_definitions (
             board_id, source_external_id, name, field_type, is_required,
             default_value, min_value, max_value, position_order, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
           RETURNING id`,
          [
            board.id,
            field.externalId,
            field.name,
            field.fieldType,
            field.required,
            field.defaultValue === null ? null : JSON.stringify(field.defaultValue),
            field.minValue,
            field.maxValue,
            field.position,
            userId
          ]
        );
        const fieldId = fieldResult.rows[0].id;
        customFieldIdMap.set(field.externalId, fieldId);
        customFieldTypeMap.set(field.externalId, field.fieldType);
        for (const [position, option] of field.options.entries()) {
          await client.query(
            `INSERT INTO custom_field_options (
               board_id, field_id, option_value, label, position_order
             ) VALUES ($1, $2, $3, $4, $5)`,
            [board.id, fieldId, option.value, option.label, position]
          );
        }
      }
      for (const sprint of projectReferences.sprints || []) {
        const sprintResult = await client.query(
          `INSERT INTO project_sprints (
             board_id, source_external_id, name, start_date, end_date,
             report_date, sprint_type, report_name, status, position_order, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            board.id,
            sprint.externalId,
            sprint.name,
            sprint.startDate,
            sprint.endDate,
            sprint.reportDate,
            sprint.sprintType,
            sprint.reportName,
            sprint.status,
            sprint.position,
            userId
          ]
        );
        sprintIdMap.set(sprint.externalId, sprintResult.rows[0].id);
      }
      for (const resource of projectReferences.resources || []) {
        const resourceResult = await client.query(
          `INSERT INTO project_resources (
             board_id, source_external_id, name, resource_type, cost_model,
             is_critical, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            board.id,
            resource.externalId,
            resource.name,
            resource.resourceType,
            resource.costModel,
            resource.isCritical,
            userId
          ]
        );
        resourceIdMap.set(resource.externalId, resourceResult.rows[0].id);
      }
      for (const financial of projectReferences.sprintFinancials || []) {
        const sprintId = sprintIdMap.get(financial.sprintExternalId);
        if (!sprintId) continue;
        await client.query(
          `INSERT INTO sprint_financials (
             board_id, sprint_id, currency, planned_cost, actual_cost,
             amount_paid, pending_payments, note, updated_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [board.id, sprintId, financial.currency, financial.plannedCost, financial.actualCost,
            financial.amountPaid, financial.pendingPayments, financial.note, userId]
        );
      }
      for (const view of projectReferences.views || []) {
        await client.query(
          `INSERT INTO project_views (board_id,name,view_kind,filter_value,configuration,position_order)
           VALUES ($1,$2,$3,$4,$5::jsonb,$6)`,
          [board.id, view.name, view.viewKind, view.filterValue, JSON.stringify(view.configuration), view.position]
        );
      }
      for (const policy of projectReferences.policies || []) {
        await client.query(
          `INSERT INTO project_policies (board_id,policy_type,configuration,enforcement_enabled)
           VALUES ($1,$2,$3::jsonb,FALSE)`,
          [board.id, policy.policyType, JSON.stringify(policy.configuration)]
        );
      }
      for (const automation of projectReferences.automations || []) {
        await client.query(
          `INSERT INTO automation_drafts (board_id,name,trigger_text,condition_text,action_text,status)
           VALUES ($1,$2,$3,$4,$5,'draft')`,
          [board.id, automation.name, automation.triggerText, automation.conditionText, automation.actionText]
        );
      }
    }

    const listIdMap = new Map();
    for (const list of [...document.board.lists].sort((left, right) => left.position - right.position)) {
      const result = await client.query(
        `INSERT INTO columns (user_id, board_id, name, color, is_done, position_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [userId, board.id, list.name, list.color, list.completed, list.position]
      );
      listIdMap.set(list.externalId, result.rows[0].id);
    }

    const subjectIdMap = new Map();
    for (const subject of document.board.subjects) {
      const result = await client.query(
        `INSERT INTO subjects (user_id, board_id, name, color)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [userId, board.id, subject.name, subject.color]
      );
      subjectIdMap.set(subject.externalId, result.rows[0].id);
    }

    const priorityIdMap = new Map();
    for (const priority of document.board.priorities) {
      const result = await client.query(
        `INSERT INTO priorities (user_id, board_id, name, color, icon, level)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [userId, board.id, priority.name, priority.color, priority.icon, priority.level]
      );
      priorityIdMap.set(priority.externalId, result.rows[0].id);
    }

    const labelIdMap = new Map();
    for (const label of document.board.labels) {
      const result = await client.query(
        `INSERT INTO labels (board_id, created_by, name, color)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [board.id, userId, label.name, label.color]
      );
      labelIdMap.set(label.externalId, result.rows[0].id);
    }

    const settings = document.board.settings;
    await client.query(
      `INSERT INTO user_settings (
         user_id, board_id, background_type, background_value, background_opacity,
         custom_image_url, color_rules_enabled, last_view
       )
       VALUES ($1, $2, $3, $4, $5, NULL, $6, $7)`,
      [
        userId,
        board.id,
        settings.backgroundType,
        settings.backgroundValue,
        settings.backgroundOpacity,
        settings.colorRulesEnabled,
        settings.lastView
      ]
    );
    for (const rule of settings.colorRules) {
      await client.query(
        `INSERT INTO color_rules (user_id, board_id, target, column_name, value_text, color)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, board.id, rule.target, rule.columnName, rule.valueText, rule.color]
      );
    }

    const taskIdMap = new Map();
    let checklistCount = 0;
    let checklistItemCount = 0;
    let externalLinkCount = 0;
    let commentCount = 0;
    let projectAssignmentCount = 0;
    const projectAssignmentsByCard = new Map();
    for (const assignment of projectReferences?.cardAssignments || []) {
      const assignments = projectAssignmentsByCard.get(assignment.cardExternalId) || [];
      assignments.push(assignment);
      projectAssignmentsByCard.set(assignment.cardExternalId, assignments);
    }
    const customFieldValuesByCard = new Map();
    for (const entry of projectReferences?.cardCustomFieldValues || []) {
      const values = customFieldValuesByCard.get(entry.cardExternalId) || [];
      values.push(entry);
      customFieldValuesByCard.set(entry.cardExternalId, values);
    }
    const planningByCard = new Map(
      (projectReferences?.cardPlanning || []).map((entry) => [entry.cardExternalId, entry])
    );
    const resourceAssignmentsByCard = new Map();
    for (const assignment of projectReferences?.cardResources || []) {
      const assignments = resourceAssignmentsByCard.get(assignment.cardExternalId) || [];
      assignments.push(assignment.resourceExternalId);
      resourceAssignmentsByCard.set(assignment.cardExternalId, assignments);
    }
    let cardResourceCount = 0;
    const cardFinancialsByCard = new Map(
      (projectReferences?.cardFinancials || []).map((entry) => [entry.cardExternalId, entry])
    );
    let cardFinancialCount = 0;

    for (const list of [...document.board.lists].sort((left, right) => left.position - right.position)) {
      for (const card of [...list.cards].sort((left, right) => left.position - right.position)) {
        const location = card.location;
        const result = await client.query(
          `INSERT INTO tasks (
             user_id, board_id, name, notes, due_date, assignee, column_id,
             subject_id, priority_id, position_order, description, start_at, due_at,
             timezone, reminder_minutes_before, completed_at, cover_color, deleted_at,
             address_text, location_name, place_id, latitude, longitude, location_updated_at
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $4, $11, $12,
             $13, $14, $15, $16, $17, $18, $19, NULL, $20, $21,
             CASE WHEN $18::varchar(500) IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END
           )
           RETURNING id`,
          [
            userId,
            board.id,
            card.name,
            card.description,
            card.dueAt ? card.dueAt.slice(0, 10) : null,
            card.legacyAssignee,
            listIdMap.get(list.externalId),
            card.subjectId ? subjectIdMap.get(card.subjectId) : null,
            card.priorityId ? priorityIdMap.get(card.priorityId) : null,
            card.position,
            card.startAt,
            card.dueAt,
            card.timezone,
            card.reminderMinutesBefore,
            card.completedAt,
            card.coverColor,
            card.archivedAt,
            location?.addressText || null,
            location?.name || null,
            location?.latitude ?? null,
            location?.longitude ?? null
          ]
        );
        const taskId = result.rows[0].id;
        taskIdMap.set(card.externalId, taskId);

        for (const entry of customFieldValuesByCard.get(card.externalId) || []) {
          const fieldId = customFieldIdMap.get(entry.fieldExternalId);
          if (!fieldId) continue;
          const fieldType = customFieldTypeMap.get(entry.fieldExternalId);
          let value = entry.value;
          if (fieldType === 'member') {
            value = projectParticipantIdMap.get(value) || null;
          } else if (fieldType === 'members') {
            value = value.map((externalId) => projectParticipantIdMap.get(externalId)).filter(Boolean);
          }
          if (value === null) continue;
          await client.query(
            `INSERT INTO custom_field_values (
               board_id, task_id, field_id, value, updated_by
             ) VALUES ($1, $2, $3, $4::jsonb, $5)`,
            [board.id, taskId, fieldId, JSON.stringify(value), userId]
          );
        }

        const planning = planningByCard.get(card.externalId);
        if (planning) {
          await client.query(
            'UPDATE tasks SET card_type = $3 WHERE board_id = $1 AND id = $2',
            [board.id, taskId, planning.cardType]
          );
          const sprintIds = planning.sprintExternalIds
            .map((externalId) => sprintIdMap.get(externalId))
            .filter(Boolean);
          if (sprintIds.length > 0) {
            await client.query(
              `INSERT INTO card_sprints (board_id, task_id, sprint_id)
               SELECT $1, $2, sprint_id FROM UNNEST($3::bigint[]) AS sprint_id`,
              [board.id, taskId, sprintIds]
            );
          }
          if (planning.deliverable) {
            await client.query(
              `INSERT INTO card_deliverables (
                 board_id, task_id, title, is_required, classification,
                 counts_as_deliverable, evidence_required, acceptance_status,
                 reviewer_participant_id, reviewed_at, review_comments, updated_by
               ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12)`,
              [
                board.id,
                taskId,
                planning.deliverable.title,
                planning.deliverable.required,
                planning.deliverable.classification,
                planning.deliverable.countsAsDeliverable,
                JSON.stringify(planning.deliverable.evidenceRequired),
                planning.deliverable.acceptanceStatus,
                projectParticipantIdMap.get(planning.deliverable.reviewerParticipantExternalId) || null,
                planning.deliverable.reviewedAt,
                planning.deliverable.reviewComments,
                userId
              ]
            );
          }
        }

        const assignedResourceIds = (resourceAssignmentsByCard.get(card.externalId) || [])
          .map((externalId) => resourceIdMap.get(externalId))
          .filter(Boolean);
        if (assignedResourceIds.length > 0) {
          await client.query(
            `INSERT INTO card_resources (board_id, task_id, resource_id, assigned_by)
             SELECT $1, $2, resource_id, $3 FROM UNNEST($4::bigint[]) AS resource_id`,
            [board.id, taskId, userId, assignedResourceIds]
          );
          cardResourceCount += assignedResourceIds.length;
        }
        const financial = cardFinancialsByCard.get(card.externalId);
        if (financial) {
          await client.query(
            `INSERT INTO card_financials (
               board_id, task_id, currency, planned_cost, actual_cost, payment_status, updated_by
             ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [board.id, taskId, financial.currency, financial.plannedCost,
              financial.actualCost, financial.paymentStatus, userId]
          );
          cardFinancialCount += 1;
        }

        for (const assignment of projectAssignmentsByCard.get(card.externalId) || []) {
          const participantId = projectParticipantIdMap.get(assignment.participantExternalId);
          if (!participantId) continue;
          await client.query(
            `INSERT INTO card_project_participants (
               board_id, task_id, participant_id, responsibility
             ) VALUES ($1, $2, $3, $4)`,
            [board.id, taskId, participantId, assignment.responsibility]
          );
          projectAssignmentCount += 1;
        }

        const assignedIds = card.memberReferenceIds
          .map((referenceId) => memberIdMap.get(referenceId))
          .filter(Boolean);
        if (assignedIds.length > 0) {
          await client.query(
            `INSERT INTO card_members (task_id, board_id, user_id, assigned_by)
             SELECT $1, $2, assigned_id, $3
             FROM UNNEST($4::int[]) AS assigned_id`,
            [taskId, board.id, userId, assignedIds]
          );
        }
        const labelIds = card.labelIds.map((labelId) => labelIdMap.get(labelId));
        if (labelIds.length > 0) {
          await client.query(
            `INSERT INTO card_labels (task_id, board_id, label_id, added_by)
             SELECT $1, $2, label_id, $3
             FROM UNNEST($4::int[]) AS label_id`,
            [taskId, board.id, userId, labelIds]
          );
        }

        for (const checklist of [...card.checklists].sort((left, right) => left.position - right.position)) {
          const checklistResult = await client.query(
            `INSERT INTO checklists (board_id, task_id, title, position_order, created_by)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [board.id, taskId, checklist.name, checklist.position, userId]
          );
          const checklistId = checklistResult.rows[0].id;
          checklistCount += 1;
          for (const item of [...checklist.items].sort((left, right) => left.position - right.position)) {
            await client.query(
              `INSERT INTO checklist_items (
                 checklist_id, board_id, title, is_completed, position_order,
                 assignee_id, due_at, created_by
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                checklistId,
                board.id,
                item.name,
                item.completed,
                item.position,
                item.assigneeReferenceId ? memberIdMap.get(item.assigneeReferenceId) || null : null,
                item.dueAt,
                userId
              ]
            );
            checklistItemCount += 1;
          }
        }

        for (const attachment of card.attachments.filter((entry) => entry.kind === 'externalLink')) {
          await client.query(
            `INSERT INTO attachments (
               board_id, task_id, uploader_id, kind, status, display_name, external_url
             )
             VALUES ($1, $2, $3, 'external_link', 'ready', $4, $5)`,
            [board.id, taskId, userId, attachment.name, attachment.url]
          );
          externalLinkCount += 1;
        }

        for (const comment of card.comments) {
          const sourceAuthor = comment.authorReferenceId
            ? document.board.members.find((member) => member.externalId === comment.authorReferenceId)
            : null;
          const commentResult = await client.query(
            `INSERT INTO comments (
               board_id, task_id, author_id, content, created_at, updated_at,
               source_author_name, source_author_email, source_created_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $5)
             RETURNING id`,
            [
              board.id,
              taskId,
              userId,
              comment.content,
              comment.createdAt,
              comment.updatedAt,
              sourceAuthor?.displayName || null,
              sourceAuthor?.email || null
            ]
          );
          const mentionedUserIds = comment.mentionedMemberReferenceIds
            .map((referenceId) => memberIdMap.get(referenceId))
            .filter(Boolean);
          if (mentionedUserIds.length > 0) {
            await client.query(
              `INSERT INTO comment_mentions (comment_id, board_id, mentioned_user_id)
               SELECT $1, $2, mentioned_user_id
               FROM UNNEST($3::int[]) AS mentioned_user_id`,
              [commentResult.rows[0].id, board.id, mentionedUserIds]
            );
          }
          commentCount += 1;
        }
      }
    }

    let dependencyCount = 0;
    for (const dependency of projectReferences?.cardDependencies || []) {
      const predecessorTaskId = taskIdMap.get(dependency.predecessorCardExternalId);
      const successorTaskId = taskIdMap.get(dependency.successorCardExternalId);
      if (!predecessorTaskId || !successorTaskId) continue;
      await client.query(
        `INSERT INTO card_dependencies (
           board_id, predecessor_task_id, successor_task_id, dependency_type, created_by
         ) VALUES ($1, $2, $3, $4, $5)`,
        [board.id, predecessorTaskId, successorTaskId, dependency.dependencyType, userId]
      );
      dependencyCount += 1;
    }

    await recordEvent({
      actorId: userId,
      resultBoardId: board.id,
      operation: 'import',
      status: 'succeeded',
      fileName: auditMetadata.fileName,
      formatName: auditMetadata.formatName,
      formatVersion: auditMetadata.formatVersion
    }, client);
    await client.query('COMMIT');
    return {
      board: { ...board, role: 'owner' },
      resolvedMemberReferenceIds: [...memberIdMap.keys()],
      counts: {
        lists: listIdMap.size,
        cards: taskIdMap.size,
        subjects: subjectIdMap.size,
        priorities: priorityIdMap.size,
        labels: labelIdMap.size,
        checklists: checklistCount,
        checklistItems: checklistItemCount,
        externalLinks: externalLinkCount,
        comments: commentCount,
        projectParticipants: projectParticipantIdMap.size,
        projectAssignments: projectAssignmentCount,
        projectSettings: projectReferences?.settings ? 1 : 0,
        customFieldDefinitions: customFieldIdMap.size,
        customFieldValues: projectReferences?.cardCustomFieldValues?.length || 0,
        projectSprints: sprintIdMap.size,
        cardSprintLinks: projectReferences?.cardPlanning?.reduce(
          (total, entry) => total + entry.sprintExternalIds.length,
          0
        ) || 0,
        cardDeliverables: projectReferences?.cardPlanning?.filter((entry) => entry.deliverable).length || 0,
        cardDependencies: dependencyCount,
        projectResources: resourceIdMap.size,
        cardResources: cardResourceCount,
        cardFinancials: cardFinancialCount,
        sprintFinancials: projectReferences?.sprintFinancials?.length || 0,
        projectViews: projectReferences?.views?.length || 0,
        projectPolicies: projectReferences?.policies?.length || 0,
        automationDrafts: projectReferences?.automations?.length || 0
      }
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function recordEvent(event, database = pool) {
  await database.query(
    `INSERT INTO board_portability_events (
       actor_id, source_board_id, result_board_id, operation, status, file_name, format_name, format_version
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      event.actorId,
      event.sourceBoardId || null,
      event.resultBoardId || null,
      event.operation,
      event.status,
      event.fileName || null,
      event.formatName || null,
      event.formatVersion || null
    ]
  );
}

module.exports = {
  getExportData,
  getWorkspaceImportContext,
  findAvailableBoardName,
  createImportedBoard,
  recordEvent
};
