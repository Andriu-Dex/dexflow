const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const cardTransfersRepository = require('../repositories/card-transfers.repository');
const tasksRepository = require('../repositories/tasks.repository');
const columnsRepository = require('../repositories/columns.repository');
const catalogsRepository = require('../repositories/catalogs.repository');
const membersRepository = require('../repositories/members.repository');
const boardAccessService = require('./board-access.service');
const cloudinaryAdapter = require('../integrations/cloudinary.adapter');
const { NotFoundError, ValidationError } = require('../errors/AppError');

async function authorizeIfBoardScoped(userId, boardId, operation) {
  if (boardId !== undefined) {
    await boardAccessService.authorizeBoard(userId, boardId, operation);
  }
}

async function runInTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function runCardTransaction(operation) {
  try {
    return await runInTransaction(operation);
  } catch (error) {
    if (error.code === '23503' && error.constraint === 'fk_card_members_board_user') {
      throw new ValidationError('Uno de los responsables ya no pertenece al tablero.');
    }
    if (error.code === '23503' && error.constraint === 'fk_card_labels_label') {
      throw new ValidationError('Una de las etiquetas ya no pertenece al tablero.');
    }
    throw error;
  }
}

function haveSameMembers(left, right) {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort((first, second) => first - second);
  const sortedRight = [...right].sort((first, second) => first - second);
  return sortedLeft.every((memberId, index) => memberId === sortedRight[index]);
}

const haveSameIds = haveSameMembers;

function normalizeDateTime(value) {
  return value ? new Date(value).toISOString() : null;
}

function getChangedCardFields(existing, data) {
  const comparisons = [
    ['name', data.name, existing.name],
    ['description', data.description ?? data.notes, existing.description ?? existing.notes ?? ''],
    ['column_id', data.column_id, existing.column_id],
    ['subject_id', data.subject_id, existing.subject_id],
    ['priority_id', data.priority_id, existing.priority_id],
    ['start_at', data.start_at, existing.start_at, normalizeDateTime],
    ['due_at', data.due_at, existing.due_at, normalizeDateTime],
    ['timezone', data.timezone, existing.timezone],
    ['reminder_minutes_before', data.reminder_minutes_before, existing.reminder_minutes_before],
    ['is_completed', data.is_completed, Boolean(existing.completed_at)],
    ['cover_color', data.cover_color, existing.cover_color]
  ];

  return comparisons
    .filter(([, nextValue]) => nextValue !== undefined)
    .filter(([, nextValue, currentValue, normalize = (value) => value]) => (
      normalize(nextValue) !== normalize(currentValue)
    ))
    .map(([field]) => field);
}

async function validateRelationships(userId, data, boardId) {
  const validations = [];
  let assignedMembers;
  let assignedLabels;

  if (data.column_id) {
    validations.push(
      columnsRepository.findById(userId, data.column_id, boardId).then((column) => {
        if (!column) {
          throw new ValidationError('La columna especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.subject_id) {
    validations.push(
      catalogsRepository.findSubjectById(userId, data.subject_id, boardId).then((subject) => {
        if (!subject) {
          throw new ValidationError('La materia especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.priority_id) {
    validations.push(
      catalogsRepository.findPriorityById(userId, data.priority_id, boardId).then((priority) => {
        if (!priority) {
          throw new ValidationError('La prioridad especificada no existe o no te pertenece.');
        }
      })
    );
  }

  if (data.member_ids !== undefined) {
    if (boardId === undefined && data.member_ids.length > 0) {
      throw new ValidationError('Los responsables requieren un tablero compartido.');
    }
    if (boardId !== undefined) {
      validations.push(
        membersRepository.findByIds(boardId, data.member_ids).then((members) => {
          if (members.length !== data.member_ids.length) {
            throw new ValidationError('Solo puedes asignar miembros de este tablero.');
          }
          assignedMembers = members;
        })
      );
    }
  }


  if (data.label_ids !== undefined) {
    if (boardId === undefined && data.label_ids.length > 0) {
      throw new ValidationError('Las etiquetas requieren un tablero compartido.');
    }
    if (boardId !== undefined) {
      validations.push(
        catalogsRepository.findLabelsByIds(boardId, data.label_ids).then((labels) => {
          if (labels.length !== data.label_ids.length) {
            throw new ValidationError('Solo puedes usar etiquetas de este tablero.');
          }
          assignedLabels = labels;
        })
      );
    }
  }

  await Promise.all(validations);
  return { assignedMembers, assignedLabels };
}

async function getAllActive(userId, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const tasks = await tasksRepository.findAllActive(userId, boardId);
  return tasks.map((task) => {
    const {
      cover_provider_key,
      cover_extension,
      cover_resource_type,
      cover_delivery_type,
      ...publicTask
    } = task;
    return {
      ...publicTask,
      cover_url: cover_provider_key
        ? cloudinaryAdapter.generatePrivateDownloadUrl({
          provider_key: cover_provider_key,
          extension: cover_extension,
          resource_type: cover_resource_type,
          delivery_type: cover_delivery_type
        }, { download: false, expiresInSeconds: 300 })
        : null
    };
  });
}

async function getArchivedTasks(userId, boardId, limit, offset) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  return tasksRepository.findArchived(userId, boardId, limit, offset);
}

async function createTask(userId, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const { assignedMembers, assignedLabels } = await validateRelationships(userId, data, boardId);
  if (boardId === undefined) return tasksRepository.create(userId, data, boardId);

  return runCardTransaction(async (client) => {
    const task = await tasksRepository.create(userId, data, boardId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'card.created',
      metadata: { task_id: task.id }
    }, client);
    if (data.member_ids?.length) {
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'card.members_changed',
        metadata: {
          task_id: task.id,
          previous_member_ids: [],
          new_member_ids: data.member_ids
        }
      }, client);
    }
    if (data.label_ids?.length) {
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'card.labels_changed',
        metadata: {
          task_id: task.id,
          previous_label_ids: [],
          new_label_ids: data.label_ids
        }
      }, client);
    }
    return { ...task, members: assignedMembers || [], labels: assignedLabels || [] };
  });
}

async function updateTask(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const { assignedMembers, assignedLabels } = await validateRelationships(userId, data, boardId);
  if (boardId === undefined) {
    const updated = await tasksRepository.update(userId, id, data, boardId);
    if (!updated) throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
    return updated;
  }

  return runCardTransaction(async (client) => {
    const existing = await tasksRepository.findByIdForUpdate(userId, id, boardId, client);
    if (!existing) throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
    const previousMemberIds = data.member_ids === undefined
      ? []
      : await tasksRepository.findMemberIds(id, boardId, client);
    const previousLabelIds = data.label_ids === undefined
      ? []
      : await tasksRepository.findLabelIds(id, boardId, client);
    const changedFields = getChangedCardFields(existing, data);
    const updated = await tasksRepository.update(userId, id, data, boardId, client);
    if (!updated) throw new NotFoundError('Tarea no encontrada o no tienes permisos.');

    if (data.member_ids !== undefined && !haveSameMembers(previousMemberIds, data.member_ids)) {
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'card.members_changed',
        metadata: {
          task_id: Number(id),
          previous_member_ids: previousMemberIds,
          new_member_ids: data.member_ids
        }
      }, client);
    }
    if (data.label_ids !== undefined && !haveSameIds(previousLabelIds, data.label_ids)) {
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'card.labels_changed',
        metadata: {
          task_id: Number(id),
          previous_label_ids: previousLabelIds,
          new_label_ids: data.label_ids
        }
      }, client);
    }
    if (changedFields.length > 0) {
      const action = changedFields.includes('is_completed')
        ? data.is_completed ? 'card.completed' : 'card.reopened'
        : 'card.updated';
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action,
        metadata: {
          task_id: Number(id),
          changed_fields: changedFields
        }
      }, client);
    }
    return {
      ...updated,
      ...(data.member_ids === undefined ? {} : { members: assignedMembers || [] }),
      ...(data.label_ids === undefined ? {} : { labels: assignedLabels || [] })
    };
  });
}

async function reorderTask(userId, id, columnId, positionOrder, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  const column = await columnsRepository.findById(userId, columnId, boardId);
  if (!column) {
    throw new ValidationError('La columna especificada no existe o no te pertenece.');
  }

  const updated = await tasksRepository.reorder(userId, id, columnId, positionOrder, boardId);
  if (!updated) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return updated;
}

async function copyTask(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  await boardAccessService.authorizeBoard(
    userId,
    data.destination_board_id,
    boardAccessService.BOARD_OPERATIONS.WRITE
  );

  return runCardTransaction(async (client) => {
    const task = await cardTransfersRepository.copyCard({
      actorId: userId,
      sourceBoardId: boardId,
      taskId: id,
      destinationBoardId: data.destination_board_id,
      destinationColumnId: data.destination_column_id,
      name: data.name,
      appendCopySuffix: true
    }, client);
    if (!task) {
      throw new NotFoundError('Tarjeta o lista de destino no encontrada o no tienes acceso.');
    }
    await activitiesRepository.create({
      boardId: data.destination_board_id,
      actorId: userId,
      taskId: task.id,
      action: 'card.copied',
      metadata: { task_id: task.id }
    }, client);
    return {
      task,
      destination_board_id: data.destination_board_id,
      source_archived: false,
      copied_discussion: false
    };
  });
}

async function moveTask(userId, id, data, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  await boardAccessService.authorizeBoard(
    userId,
    data.destination_board_id,
    boardAccessService.BOARD_OPERATIONS.WRITE
  );

  return runCardTransaction(async (client) => {
    if (boardId === data.destination_board_id) {
      const task = await cardTransfersRepository.moveWithinBoard(
        userId,
        boardId,
        id,
        data.destination_column_id,
        client
      );
      if (!task) {
        throw new NotFoundError('Tarjeta o lista de destino no encontrada o no tienes acceso.');
      }
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        taskId: task.id,
        action: 'card.moved',
        metadata: {
          task_id: task.id,
          destination_column_id: data.destination_column_id
        }
      }, client);
      return {
        task,
        destination_board_id: boardId,
        source_archived: false,
        copied_discussion: true
      };
    }

    const task = await cardTransfersRepository.copyCard({
      actorId: userId,
      sourceBoardId: boardId,
      taskId: id,
      destinationBoardId: data.destination_board_id,
      destinationColumnId: data.destination_column_id,
      appendCopySuffix: false
    }, client);
    if (!task) {
      throw new NotFoundError('Tarjeta o lista de destino no encontrada o no tienes acceso.');
    }
    const archived = await cardTransfersRepository.archiveSource(boardId, id, client);
    if (!archived) {
      throw new NotFoundError('Tarjeta no encontrada o no tienes acceso.');
    }
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId: Number(id),
      action: 'card.moved_out',
      metadata: { task_id: Number(id) }
    }, client);
    await activitiesRepository.create({
      boardId: data.destination_board_id,
      actorId: userId,
      taskId: task.id,
      action: 'card.moved_in',
      metadata: { task_id: task.id }
    }, client);
    return {
      task,
      destination_board_id: data.destination_board_id,
      source_archived: true,
      copied_discussion: false
    };
  });
}

async function softDeleteTask(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  if (boardId === undefined) {
    const deleted = await tasksRepository.softDelete(userId, id, boardId);
    if (!deleted) throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
    return true;
  }
  return runCardTransaction(async (client) => {
    const deleted = await tasksRepository.softDelete(userId, id, boardId, client);
    if (!deleted) throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'card.archived',
      metadata: { task_id: Number(id) }
    }, client);
    return true;
  });
}

async function restoreTask(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runCardTransaction(async (client) => {
    const restored = await tasksRepository.restore(userId, id, boardId, client);
    if (!restored) throw new NotFoundError('Tarjeta archivada no encontrada o no tienes permisos.');
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'card.restored',
      metadata: { task_id: Number(id) }
    }, client);
    return restored;
  });
}

async function hardDeleteTask(userId, id, boardId) {
  await authorizeIfBoardScoped(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  if (boardId !== undefined) {
    return runCardTransaction(async (client) => {
      const deleted = await tasksRepository.hardDelete(userId, id, boardId, client);
      if (!deleted) throw new NotFoundError('Tarjeta archivada no encontrada o no tienes permisos.');
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        action: 'card.deleted',
        metadata: { deleted_task_id: Number(id) }
      }, client);
      return true;
    });
  }
  const deleted = await tasksRepository.hardDelete(userId, id, boardId);
  if (!deleted) throw new NotFoundError('Tarjeta archivada no encontrada o no tienes permisos.');
  return true;
}

module.exports = {
  async getPersonalTasks(userId, filters) {
    const limit = 30;
    const rows = await tasksRepository.findAssigned(userId, filters, limit + 1);
    return { items: rows.slice(0, limit), has_more: rows.length > limit };
  },
  getAllActive,
  getArchivedTasks,
  createTask,
  updateTask,
  reorderTask,
  copyTask,
  moveTask,
  softDeleteTask,
  restoreTask,
  hardDeleteTask
};
