const crypto = require('crypto');
const pool = require('../config/database');
const activitiesRepository = require('../repositories/activities.repository');
const invitationsRepository = require('../repositories/invitations.repository');
const usersRepository = require('../repositories/users.repository');
const emailAdapter = require('../integrations/email.adapter');
const logger = require('../utils/logger');
const { BOARD_OPERATIONS, authorizeBoard } = require('./board-access.service');
const {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError
} = require('../errors/AppError');

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const invitationResponse = Object.freeze({
  message: 'Si el correo puede recibir la invitación, enviaremos las instrucciones para unirse.'
});

function generateInvitationToken() {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

function createExpiration(expiresInDays) {
  return new Date(Date.now() + expiresInDays * DAY_IN_MILLISECONDS);
}

function createShareableLinkResponse(invitation, token) {
  return {
    invitation: {
      id: invitation.id,
      board_id: invitation.board_id,
      delivery_method: invitation.delivery_method,
      role: invitation.role,
      status: invitation.status,
      expires_at: invitation.expires_at
    },
    invitation_url: emailAdapter.createInvitationUrl(token),
    message: 'Enlace de invitación generado. Cópialo antes de cerrar esta ventana.'
  };
}

async function runInTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      logger.error('Failed to roll back board invitation operation', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function cancelUndeliveredInvitation(boardId, invitationId, actorId) {
  try {
    await runInTransaction(async (client) => {
      const invitation = await invitationsRepository.cancel(boardId, invitationId, client);
      if (!invitation) return;
      await activitiesRepository.create({
        boardId,
        actorId,
        invitationId,
        action: 'invitation.cancelled',
        metadata: { reason: 'delivery_failed' }
      }, client);
    });
  } catch (cleanupError) {
    logger.error('Failed to invalidate an undelivered board invitation', cleanupError);
  }
}

async function sendInvitation(invitation, board, inviter, token) {
  try {
    await emailAdapter.sendBoardInvitationEmail({
      recipient: invitation.email,
      inviterName: inviter.name,
      boardName: board.name,
      role: invitation.role,
      token,
      expiresAt: invitation.expires_at
    });
  } catch (error) {
    logger.error('Board invitation email delivery failed', error);
    await cancelUndeliveredInvitation(invitation.board_id, invitation.id, invitation.invited_by);
    throw new AppError(
      'No se pudo enviar la invitación. Inténtalo de nuevo más tarde.',
      502,
      'EMAIL_DELIVERY_ERROR'
    );
  }
}

async function createInvitation(userId, boardId, input) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  await invitationsRepository.expirePending(boardId);

  if (input.delivery_method === 'email') {
    const existingMember = await invitationsRepository.findMemberByEmail(boardId, input.email);
    if (existingMember) return invitationResponse;

    const pendingInvitation = await invitationsRepository.findPending(boardId, input.email);
    if (pendingInvitation) {
      throw new ConflictError('Ya existe una invitación pendiente para este correo.');
    }
  }

  const inviter = await usersRepository.findById(userId);
  if (!inviter) throw new UnauthorizedError('La sesión ya no corresponde a un usuario válido.');

  const { token, tokenHash } = generateInvitationToken();
  let invitation;
  try {
    invitation = await runInTransaction(async (client) => {
      const created = await invitationsRepository.create({
        boardId,
        email: input.email,
        deliveryMethod: input.delivery_method,
        role: input.role,
        tokenHash,
        invitedBy: userId,
        expiresAt: createExpiration(input.expires_in_days)
      }, client);
      await activitiesRepository.create({
        boardId,
        actorId: userId,
        invitationId: created.id,
        action: 'invitation.created',
        metadata: { delivery_method: input.delivery_method, role: input.role }
      }, client);
      return created;
    });
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Ya existe una invitación pendiente para este correo.');
    }
    throw error;
  }

  if (input.delivery_method === 'link') {
    return createShareableLinkResponse(invitation, token);
  }

  await sendInvitation(invitation, board, inviter, token);
  return invitationResponse;
}

async function listInvitations(userId, boardId, { limit, offset }) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  await invitationsRepository.expirePending(boardId);
  const rows = await invitationsRepository.list(boardId, limit + 1, offset);
  const hasMore = rows.length > limit;
  return {
    items: hasMore ? rows.slice(0, limit) : rows,
    pagination: { limit, offset, has_more: hasMore }
  };
}

async function resendInvitation(userId, boardId, invitationId, { expires_in_days: expiresInDays }) {
  const board = await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  await invitationsRepository.expirePending(boardId);
  const existing = await invitationsRepository.findForBoard(boardId, invitationId);
  if (!existing) throw new NotFoundError('Invitación no encontrada.');
  if (!['pending', 'expired'].includes(existing.status)) {
    throw new ConflictError('Esta invitación ya no se puede reenviar.');
  }

  const inviter = await usersRepository.findById(userId);
  if (!inviter) throw new UnauthorizedError('La sesión ya no corresponde a un usuario válido.');
  const { token, tokenHash } = generateInvitationToken();
  const invitation = await runInTransaction(async (client) => {
    const rotated = await invitationsRepository.rotate(
      invitationId,
      tokenHash,
      createExpiration(expiresInDays),
      userId,
      client
    );
    if (!rotated) throw new ConflictError('Esta invitación ya no se puede reenviar.');
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      invitationId,
      action: 'invitation.regenerated',
      metadata: { delivery_method: rotated.delivery_method, role: rotated.role }
    }, client);
    return rotated;
  });

  if (invitation.delivery_method === 'link') {
    return createShareableLinkResponse(invitation, token);
  }

  await sendInvitation(invitation, board, inviter, token);
  return { message: 'Invitación reenviada correctamente.' };
}

async function cancelInvitation(userId, boardId, invitationId) {
  await authorizeBoard(userId, boardId, BOARD_OPERATIONS.ADMINISTER);
  const existing = await invitationsRepository.findForBoard(boardId, invitationId);
  if (!existing) throw new NotFoundError('Invitación no encontrada.');
  if (!['pending', 'expired'].includes(existing.status)) {
    throw new ConflictError('Esta invitación ya no se puede cancelar.');
  }
  const invitation = await runInTransaction(async (client) => {
    const cancelled = await invitationsRepository.cancel(boardId, invitationId, client);
    if (!cancelled) throw new ConflictError('Esta invitación ya no se puede cancelar.');
    await activitiesRepository.create({
      boardId,
      actorId: userId,
      invitationId,
      action: 'invitation.cancelled',
      metadata: { reason: 'user_request' }
    }, client);
    return cancelled;
  });
  return invitation;
}

async function acceptInvitation(userId, token) {
  const user = await usersRepository.findById(userId);
  if (!user) throw new UnauthorizedError('La sesión ya no corresponde a un usuario válido.');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const client = await pool.connect();
  let transactionCompleted = false;

  try {
    await client.query('BEGIN');
    const invitation = await invitationsRepository.findByTokenHash(tokenHash, client);
    if (!invitation || invitation.status !== 'pending') {
      throw new AppError(
        'La invitación no es válida o ya no está disponible.',
        400,
        'INVITATION_INVALID'
      );
    }
    if (new Date(invitation.expires_at) <= new Date()) {
      await invitationsRepository.markExpired(invitation.id, client);
      await client.query('COMMIT');
      transactionCompleted = true;
      throw new AppError(
        'La invitación ha expirado. Solicita una nueva.',
        410,
        'INVITATION_EXPIRED'
      );
    }
    if (invitation.is_archived) {
      throw new ConflictError('No puedes unirte a un tablero archivado.');
    }
    if (invitation.delivery_method === 'email' && user.email.toLowerCase() !== invitation.email) {
      throw new ForbiddenError('Inicia sesión con el correo al que se envió la invitación.');
    }

    await invitationsRepository.addBoardMember(
      invitation.board_id,
      userId,
      invitation.role,
      client
    );
    const accepted = await invitationsRepository.markAccepted(invitation.id, userId, client);
    if (!accepted) {
      throw new ConflictError('Esta invitación ya fue procesada.');
    }
    await activitiesRepository.create({
      boardId: invitation.board_id,
      actorId: userId,
      targetUserId: userId,
      invitationId: invitation.id,
      action: 'invitation.accepted',
      metadata: { delivery_method: invitation.delivery_method, role: invitation.role }
    }, client);
    await client.query('COMMIT');
    transactionCompleted = true;
    return {
      board_id: invitation.board_id,
      board_name: invitation.board_name,
      delivery_method: invitation.delivery_method,
      role: invitation.role,
      message: `Ahora formas parte de ${invitation.board_name}.`
    };
  } catch (error) {
    if (!transactionCompleted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        logger.error('Failed to roll back board invitation acceptance', rollbackError);
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createInvitation,
  listInvitations,
  resendInvitation,
  cancelInvitation,
  acceptInvitation
};
