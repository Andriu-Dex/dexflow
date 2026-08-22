const imagesService = require('../services/images.service');

async function getSignature(req, res, next) {
  try {
    const signatureData = imagesService.getUploadSignature();
    res.status(200).json({ data: signatureData });
  } catch (error) {
    next(error);
  }
}

async function getImages(req, res, next) {
  try {
    const { taskId } = req.params;
    const images = await imagesService.getImagesByTaskId(req.user.id, taskId);
    res.status(200).json({ data: images });
  } catch (error) {
    next(error);
  }
}

async function saveMetadata(req, res, next) {
  try {
    const image = await imagesService.saveImageMetadata(req.user.id, req.body);
    res.status(201).json({ data: image });
  } catch (error) {
    next(error);
  }
}

async function deleteImage(req, res, next) {
  try {
    await imagesService.deleteImage(req.user.id, req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSignature,
  getImages,
  saveMetadata,
  deleteImage
};
