const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const checklistsRepository = require('../repositories/checklists.repository');
const columnsRepository = require('../repositories/columns.repository');
const membersRepository = require('../repositories/members.repository');
const tasksRepository = require('../repositories/tasks.repository');
const boardAccessService = require('./board-access.service');
const { NotFoundError, ValidationError } = require('../errors/AppError');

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

async function authorize(userId, boardId, operation) {
  return boardAccessService.authorizeBoard(userId, boardId, operation);
}

function checklistNotFound() {
  return new NotFoundError('Checklist no encontrado o no tienes acceso.');
}

function itemNotFound() {
  return new NotFoundError('Elemento de checklist no encontrado o no tienes acceso.');
}

async function validateAssignee(boardId, assigneeId, database) {
  if (assigneeId === undefined || assigneeId === null) return;
  const members = await membersRepository.findUsersForUpdate(boardId, [assigneeId], database);
  if (members.length !== 1) {
    throw new ValidationError('Solo puedes asignar miembros de este tablero.');
  }
}

async function listChecklists(userId, boardId, taskId) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const task = await tasksRepository.findById(userId, taskId, boardId);
  if (!task) throw checklistNotFound();
  return checklistsRepository.list(boardId, taskId);
}

async function createChecklist(userId, boardId, taskId, title) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const checklist = await checklistsRepository.createChecklist(
      boardId,
      taskId,
      title,
      userId,
      client
    );
    if (!checklist) throw checklistNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.created',
      metadata: { task_id: Number(taskId), checklist_id: checklist.id }
    }, client);
    return { ...checklist, items: [] };
  });
}

async function updateChecklist(userId, boardId, taskId, checklistId, title) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const checklist = await checklistsRepository.updateChecklist(
      boardId,
      taskId,
      checklistId,
      title,
      client
    );
    if (!checklist) throw checklistNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.updated',
      metadata: { task_id: Number(taskId), checklist_id: Number(checklistId) }
    }, client);
    return checklist;
  });
}

async function deleteChecklist(userId, boardId, taskId, checklistId) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const deleted = await checklistsRepository.deleteChecklist(
      boardId,
      taskId,
      checklistId,
      client
    );
    if (!deleted) throw checklistNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.deleted',
      metadata: { task_id: Number(taskId), checklist_id: Number(checklistId) }
    }, client);
    return true;
  });
}

async function reorderChecklist(userId, boardId, taskId, checklistId, positionOrder) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const checklist = await checklistsRepository.reorderChecklist(
      boardId,
      taskId,
      checklistId,
      positionOrder,
      client
    );
    if (!checklist) throw checklistNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.reordered',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        position_order: checklist.position_order
      }
    }, client);
    return checklist;
  });
}

async function createItem(userId, boardId, taskId, checklistId, data) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    await validateAssignee(boardId, data.assignee_id, client);
    const item = await checklistsRepository.createItem(
      boardId,
      taskId,
      checklistId,
      data,
      userId,
      client
    );
    if (!item) throw checklistNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.item_created',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        checklist_item_id: item.id
      }
    }, client);
    return item;
  });
}

async function updateItem(userId, boardId, taskId, checklistId, itemId, data) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    await validateAssignee(boardId, data.assignee_id, client);
    const existing = await checklistsRepository.findItemForUpdate(
      boardId,
      taskId,
      checklistId,
      itemId,
      client
    );
    if (!existing) throw itemNotFound();
    const item = await checklistsRepository.updateItem(
      boardId,
      taskId,
      checklistId,
      itemId,
      data,
      client
    );
    const changedFields = Object.keys(data);
    const completionChanged = data.is_completed !== undefined
      && data.is_completed !== existing.is_completed;
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: completionChanged
        ? data.is_completed ? 'checklist.item_completed' : 'checklist.item_reopened'
        : 'checklist.item_updated',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        checklist_item_id: Number(itemId),
        changed_fields: changedFields
      }
    }, client);
    return item;
  });
}

async function deleteItem(userId, boardId, taskId, checklistId, itemId) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const deleted = await checklistsRepository.deleteItem(
      boardId,
      taskId,
      checklistId,
      itemId,
      client
    );
    if (!deleted) throw itemNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.item_deleted',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        checklist_item_id: Number(itemId)
      }
    }, client);
    return true;
  });
}

async function reorderItem(userId, boardId, taskId, checklistId, itemId, positionOrder) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const item = await checklistsRepository.reorderItem(
      boardId,
      taskId,
      checklistId,
      itemId,
      positionOrder,
      client
    );
    if (!item) throw itemNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.item_reordered',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        checklist_item_id: Number(itemId),
        position_order: item.position_order
      }
    }, client);
    return item;
  });
}

async function convertItem(userId, boardId, taskId, checklistId, itemId, columnId) {
  await authorize(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  if (columnId !== undefined) {
    const column = await columnsRepository.findById(userId, columnId, boardId);
    if (!column) throw new ValidationError('La columna especificada no existe en este tablero.');
  }

  return runInTransaction(async (client) => {
    const item = await checklistsRepository.findItemForUpdate(
      boardId,
      taskId,
      checklistId,
      itemId,
      client
    );
    if (!item) throw itemNotFound();
    await validateAssignee(boardId, item.assignee_id, client);
    const task = await tasksRepository.create(userId, {
      name: item.title,
      description: '',
      column_id: columnId ?? item.column_id,
      subject_id: null,
      priority_id: null,
      due_at: item.due_at ? new Date(item.due_at).toISOString() : null,
      timezone: 'UTC',
      member_ids: item.assignee_id ? [item.assignee_id] : []
    }, boardId, client);
    await checklistsRepository.deleteItem(boardId, taskId, checklistId, itemId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'card.created',
      metadata: { task_id: task.id, source: 'checklist_item' }
    }, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      action: 'checklist.item_converted',
      metadata: {
        task_id: Number(taskId),
        checklist_id: Number(checklistId),
        checklist_item_id: Number(itemId),
        created_task_id: task.id
      }
    }, client);
    return task;
  });
}

module.exports = {
  listChecklists,
  createChecklist,
  updateChecklist,
  deleteChecklist,
  reorderChecklist,
  createItem,
  updateItem,
  deleteItem,
  reorderItem,
  convertItem
};
