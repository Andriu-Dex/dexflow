const imagesRepository = require('../repositories/images.repository');
const tasksRepository = require('../repositories/tasks.repository');
const cloudinaryAdapter = require('../integrations/cloudinary.adapter');
const { NotFoundError, ValidationError, ConflictError } = require('../errors/AppError');
const logger = require('../utils/logger');

function getUploadSignature() {
  return cloudinaryAdapter.generateUploadSignature();
}

async function getImagesByTaskId(userId, taskId) {
  const task = await tasksRepository.findById(userId, taskId);
  if (!task) {
    throw new NotFoundError('Tarea no encontrada o no tienes permisos.');
  }
  return await imagesRepository.findByTaskId(userId, taskId);
}

async function saveImageMetadata(userId, data) {
  // Validate task belongs to user
  const task = await tasksRepository.findById(userId, data.task_id);
  if (!task) {
    throw new ValidationError('La tarea especificada no existe o no te pertenece.');
  }

  // Security check: ensure the signature matches to prevent spoofing
  const isValid = cloudinaryAdapter.verifySignature(data.public_id, data.version, data.signature);
  if (!isValid) {
    throw new ValidationError('Firma de Cloudinary inválida.');
  }

  try {
    return await imagesRepository.create(userId, {
      task_id: data.task_id,
      cloudinary_asset_id: data.asset_id,
      public_id: data.public_id,
      filename: data.original_filename,
      secure_url: data.secure_url,
      resource_type: data.resource_type,
      type: data.format // e.g. 'png', 'jpg'
    });
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('Esta imagen ya fue registrada.');
    }
    throw error;
  }
}

async function deleteImage(userId, id) {
  // First get the public_id to delete from Cloudinary
  const publicId = await imagesRepository.deleteImage(userId, id);
  if (!publicId) {
    throw new NotFoundError('Imagen no encontrada o no tienes permisos.');
  }

  // Delete from Cloudinary
  try {
    await cloudinaryAdapter.deleteAsset(publicId);
  } catch (error) {
    logger.error('Cloudinary cleanup failed after deleting image metadata', error);
    // Even if Cloudinary deletion fails, we've already deleted it from DB. 
    // This could leave orphans in Cloudinary, but the DB is clean. 
    // A robust system might use a message queue or background job to retry.
  }

  return true;
}

module.exports = {
  getUploadSignature,
  getImagesByTaskId,
  saveImageMetadata,
  deleteImage
};
