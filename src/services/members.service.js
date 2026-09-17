const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const membersRepository = require('../repositories/members.repository');
const checklistsRepository = require('../repositories/checklists.repository');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const { ConflictError, ForbiddenError, NotFoundError } = require('../errors/AppError');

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

async function listMembers(userId, boardId, { limit, offset }) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  const rows = await membersRepository.list(boardId, userId, limit + 1, offset);
  const hasMore = rows.length > limit;
  return {
    items: hasMore ? rows.slice(0, limit) : rows,
    pagination: { limit, offset, has_more: hasMore }
  };
}

async function getLockedContext(client, actorId, boardId, targetId) {
  const board = await membersRepository.findBoardForUpdate(boardId, client);
  const memberships = await membersRepository.findUsersForUpdate(
    boardId,
    [actorId, targetId],
    client
  );
  const actor = memberships.find((membership) => membership.user_id === actorId);
  const target = memberships.find((membership) => membership.user_id === targetId);
  if (!board || !actor) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
  if (!target) throw new NotFoundError('Miembro no encontrado en este tablero.');
  if (board.is_archived) throw new ConflictError('No puedes modificar miembros de un tablero archivado.');
  return { board, actor, target };
}

function assertCanManageMember(actor, target, requestedRole) {
  if (!['owner', 'admin'].includes(actor.role)) {
    throw new ForbiddenError('Tu rol no permite administrar miembros.');
  }
  if (actor.user_id === target.user_id) {
    throw new ConflictError('Usa la opción para abandonar el tablero.');
  }
  if (target.role === 'owner') {
    throw new ForbiddenError('La propiedad solo puede cambiarse mediante una transferencia.');
  }
  if (actor.role === 'admin' && target.role === 'admin') {
    throw new ForbiddenError('Un administrador no puede modificar a otro administrador.');
  }
  if (actor.role === 'admin' && requestedRole === 'admin') {
    throw new ForbiddenError('Solo el propietario puede asignar administradores.');
  }
}

async function updateMemberRole(userId, boardId, memberId, role) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runInTransaction(async (client) => {
    const { actor, target } = await getLockedContext(client, userId, boardId, memberId);
    assertCanManageMember(actor, target, role);
    const membership = await membersRepository.updateRole(boardId, memberId, role, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      targetUserId: memberId,
      action: 'member.role_changed',
      metadata: { previous_role: target.role, new_role: role }
    }, client);
    return { ...target, ...membership };
  });
}

async function removeMember(userId, boardId, memberId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runInTransaction(async (client) => {
    const { actor, target } = await getLockedContext(client, userId, boardId, memberId);
    assertCanManageMember(actor, target);
    await checklistsRepository.clearMemberAssignments(boardId, memberId, client);
    await membersRepository.remove(boardId, memberId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      targetUserId: memberId,
      action: 'member.removed',
      metadata: { previous_role: target.role }
    }, client);
    return { message: `${target.name} fue retirado del tablero.` };
  });
}

async function leaveBoard(userId, boardId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.READ);
  return runInTransaction(async (client) => {
    const board = await membersRepository.findBoardForUpdate(boardId, client);
    const membership = await membersRepository.findByUser(
      boardId,
      userId,
      client,
      { forUpdate: true }
    );
    if (!board || !membership) throw new NotFoundError('Tablero no encontrado o no tienes acceso.');
    if (membership.role === 'owner' || board.owner_id === userId) {
      throw new ConflictError('Transfiere la propiedad antes de abandonar el tablero.');
    }
    await checklistsRepository.clearMemberAssignments(boardId, userId, client);
    await membersRepository.remove(boardId, userId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      targetUserId: userId,
      action: 'member.left',
      metadata: { previous_role: membership.role }
    }, client);
    return { message: 'Abandonaste el tablero correctamente.' };
  });
}

async function transferOwnership(userId, boardId, memberId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  return runInTransaction(async (client) => {
    const { board, actor, target } = await getLockedContext(client, userId, boardId, memberId);
    if (actor.role !== 'owner' || board.owner_id !== userId) {
      throw new ForbiddenError('Solo el propietario puede transferir el tablero.');
    }
    if (target.role === 'owner') {
      throw new ConflictError('Este usuario ya es el propietario del tablero.');
    }
    await membersRepository.updateRole(boardId, userId, 'admin', client);
    await membersRepository.updateRole(boardId, memberId, 'owner', client);
    await membersRepository.updateOwner(boardId, memberId, client);
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      targetUserId: memberId,
      action: 'board.ownership_transferred',
      metadata: { previous_owner_role: 'admin', new_owner_role: 'owner' }
    }, client);
    return {
      board_id: boardId,
      previous_owner_id: userId,
      owner_id: memberId,
      message: `${target.name} ahora es propietario del tablero.`
    };
  });
}

module.exports = {
  listMembers,
  updateMemberRole,
  removeMember,
  leaveBoard,
  transferOwnership
};
