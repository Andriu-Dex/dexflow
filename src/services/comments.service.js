const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const commentsRepository = require('../repositories/comments.repository');
const membersRepository = require('../repositories/members.repository');
const tasksRepository = require('../repositories/tasks.repository');
const boardAccessService = require('./board-access.service');
const { ForbiddenError, NotFoundError, ValidationError } = require('../errors/AppError');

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

function commentNotFound() {
  return new NotFoundError('Comentario no encontrado o no tienes acceso.');
}

async function validateMentions(boardId, mentionedUserIds, database) {
  if (mentionedUserIds.length === 0) return [];
  const members = await membersRepository.findUsersForUpdate(boardId, mentionedUserIds, database);
  if (members.length !== mentionedUserIds.length) {
    throw new ValidationError('Solo puedes mencionar miembros de este tablero.');
  }
  return members;
}

async function listTimeline(userId, boardId, taskId, { limit, offset }) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.READ);
  const task = await tasksRepository.findById(userId, taskId, boardId);
  if (!task) throw commentNotFound();
  return commentsRepository.listTimeline(boardId, taskId, limit, offset);
}

async function createComment(userId, boardId, taskId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    await validateMentions(boardId, data.mentioned_user_ids, client);
    const comment = await commentsRepository.create(
      boardId,
      taskId,
      userId,
      data.content,
      data.mentioned_user_ids,
      client
    );
    if (!comment) throw commentNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'comment.created',
      metadata: {
        task_id: Number(taskId),
        comment_id: comment.id,
        mentioned_user_ids: data.mentioned_user_ids
      }
    }, client);
    return comment;
  });
}

async function updateComment(userId, boardId, taskId, commentId, data) {
  await boardAccessService.authorizeBoard(userId, boardId, boardAccessService.BOARD_OPERATIONS.WRITE);
  return runInTransaction(async (client) => {
    const existing = await commentsRepository.findForUpdate(
      boardId,
      taskId,
      commentId,
      client
    );
    if (!existing) throw commentNotFound();
    if (existing.author_id !== userId) {
      throw new ForbiddenError('Solo puedes editar tus propios comentarios.');
    }
    await validateMentions(boardId, data.mentioned_user_ids, client);
    const comment = await commentsRepository.update(
      boardId,
      taskId,
      commentId,
      data.content,
      data.mentioned_user_ids,
      client
    );
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'comment.updated',
      metadata: {
        task_id: Number(taskId),
        comment_id: Number(commentId),
        mentioned_user_ids: data.mentioned_user_ids
      }
    }, client);
    return comment;
  });
}

async function deleteComment(userId, boardId, taskId, commentId) {
  const board = await boardAccessService.authorizeBoard(
    userId,
    boardId,
    boardAccessService.BOARD_OPERATIONS.WRITE
  );
  return runInTransaction(async (client) => {
    const existing = await commentsRepository.findForUpdate(
      boardId,
      taskId,
      commentId,
      client
    );
    if (!existing) throw commentNotFound();
    const canModerate = ['owner', 'admin'].includes(board.role);
    if (existing.author_id !== userId && !canModerate) {
      throw new ForbiddenError('Solo puedes eliminar tus propios comentarios.');
    }
    const deleted = await commentsRepository.remove(boardId, taskId, commentId, client);
    if (!deleted) throw commentNotFound();
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      taskId,
      action: 'comment.deleted',
      metadata: {
        task_id: Number(taskId),
        comment_id: Number(commentId),
        author_id: existing.author_id
      }
    }, client);
    return true;
  });
}

module.exports = {
  listTimeline,
  createComment,
  updateComment,
  deleteComment
};
