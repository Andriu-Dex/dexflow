const membersService = require('../services/members.service');

async function listMembers(req, res, next) {
  try {
    const result = await membersService.listMembers(req.user.id, req.params.boardId, req.query);
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function updateMemberRole(req, res, next) {
  try {
    const member = await membersService.updateMemberRole(
      req.user.id,
      req.params.boardId,
      req.params.memberId,
      req.body.role
    );
    return res.status(200).json({ data: member });
  } catch (error) {
    next(error);
  }
}

async function removeMember(req, res, next) {
  try {
    const result = await membersService.removeMember(
      req.user.id,
      req.params.boardId,
      req.params.memberId
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function leaveBoard(req, res, next) {
  try {
    const result = await membersService.leaveBoard(req.user.id, req.params.boardId);
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

async function transferOwnership(req, res, next) {
  try {
    const result = await membersService.transferOwnership(
      req.user.id,
      req.params.boardId,
      req.params.memberId
    );
    return res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listMembers,
  updateMemberRole,
  removeMember,
  leaveBoard,
  transferOwnership
};
