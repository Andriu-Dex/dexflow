const invitationsService = require('../services/invitations.service');

async function createInvitation(req, res, next) {
  try {
    const result = await invitationsService.createInvitation(
      req.user.id,
      req.params.boardId,
      req.body
    );
    return res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function listInvitations(req, res, next) {
  try {
    const result = await invitationsService.listInvitations(
      req.user.id,
      req.params.boardId,
      req.query
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function resendInvitation(req, res, next) {
  try {
    const result = await invitationsService.resendInvitation(
      req.user.id,
      req.params.boardId,
      req.params.invitationId,
      req.body
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function cancelInvitation(req, res, next) {
  try {
    const result = await invitationsService.cancelInvitation(
      req.user.id,
      req.params.boardId,
      req.params.invitationId
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function acceptInvitation(req, res, next) {
  try {
    const result = await invitationsService.acceptInvitation(req.user.id, req.body.token);
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createInvitation,
  listInvitations,
  resendInvitation,
  cancelInvitation,
  acceptInvitation
};
