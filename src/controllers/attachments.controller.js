const attachmentsService = require('../services/attachments.service');

function context(req) {
  return [req.user.id, Number(req.params.boardId), Number(req.params.taskId)];
}

async function listAttachments(req, res, next) {
  try {
    const attachments = await attachmentsService.listAttachments(...context(req));
    res.status(200).json({ data: attachments });
  } catch (error) {
    next(error);
  }
}

async function createUpload(req, res, next) {
  try {
    const upload = await attachmentsService.createUpload(...context(req), req.body);
    res.status(201).json({ data: upload });
  } catch (error) {
    next(error);
  }
}

async function confirmUpload(req, res, next) {
  try {
    const attachment = await attachmentsService.confirmUpload(
      ...context(req),
      Number(req.params.attachmentId),
      req.body
    );
    res.status(200).json({ data: attachment });
  } catch (error) {
    next(error);
  }
}

async function createExternalLink(req, res, next) {
  try {
    const attachment = await attachmentsService.createExternalLink(...context(req), req.body);
    res.status(201).json({ data: attachment });
  } catch (error) {
    next(error);
  }
}

async function renameAttachment(req, res, next) {
  try {
    const attachment = await attachmentsService.renameAttachment(
      ...context(req),
      Number(req.params.attachmentId),
      req.body.display_name
    );
    res.status(200).json({ data: attachment });
  } catch (error) {
    next(error);
  }
}

async function setTaskCover(req, res, next) {
  try {
    const cover = await attachmentsService.setTaskCover(
      ...context(req),
      req.body.attachment_id
    );
    res.status(200).json({ data: cover });
  } catch (error) {
    next(error);
  }
}

async function getAttachmentAccess(req, res, next) {
  try {
    const access = await attachmentsService.getAttachmentAccess(
      ...context(req),
      Number(req.params.attachmentId),
      req.query.preview === 'true'
    );
    res.status(200).json({ data: access });
  } catch (error) {
    next(error);
  }
}

async function deleteAttachment(req, res, next) {
  try {
    await attachmentsService.deleteAttachment(
      ...context(req),
      Number(req.params.attachmentId)
    );
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listAttachments,
  createUpload,
  confirmUpload,
  createExternalLink,
  renameAttachment,
  setTaskCover,
  getAttachmentAccess,
  deleteAttachment
};
