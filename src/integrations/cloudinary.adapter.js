const cloudinary = require('cloudinary').v2;
const config = require('../config/env');
const logger = require('../utils/logger');

if (config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });
} else {
  logger.warn('Cloudinary configuration is missing');
}

/**
 * Generate a signature for secure direct upload from the client
 * @param {string} folder Target folder in Cloudinary
 * @returns {Object} signature, timestamp, apiKey, cloudName
 */
function generateUploadSignature(folder = 'dex_flow') {
  const timestamp = Math.round((new Date).getTime() / 1000);

  // Sign the allowed image formats so clients cannot expand the upload policy.
  const paramsToSign = {
    timestamp,
    folder,
    allowed_formats: 'jpg,jpeg,png,gif,webp'
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, config.cloudinary.apiSecret);

  return {
    signature,
    timestamp,
    folder,
    apiKey: config.cloudinary.apiKey,
    cloudName: config.cloudinary.cloudName,
    allowedFormats: paramsToSign.allowed_formats
  };
}

function generateAttachmentUploadSignature({ folder, publicId, allowedFormats }) {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    allowed_formats: allowedFormats.join(','),
    folder,
    overwrite: false,
    public_id: publicId,
    timestamp,
    type: 'authenticated',
    unique_filename: false,
    use_filename: false
  };
  return {
    apiKey: config.cloudinary.apiKey,
    cloudName: config.cloudinary.cloudName,
    params,
    signature: cloudinary.utils.api_sign_request(params, config.cloudinary.apiSecret)
  };
}

/**
 * Delete an asset from Cloudinary
 * @param {string} publicId The public ID of the asset
 */
async function deleteAsset(publicId, options = {}) {
  if (!publicId) return;
  return new Promise((resolve, reject) => {
    cloudinary.uploader.destroy(publicId, options, (error, result) => {
      if (error) {
        logger.error('Failed to delete an asset from Cloudinary', error);
        return reject(error);
      }
      resolve(result);
    });
  });
}

function generatePrivateDownloadUrl(asset, { download = true, expiresInSeconds = 300 } = {}) {
  return cloudinary.utils.private_download_url(asset.provider_key, asset.extension, {
    resource_type: asset.resource_type,
    type: asset.delivery_type,
    attachment: download,
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds
  });
}

/**
 * Verify a webhook or response signature from Cloudinary
 * Important to verify that the client hasn't spoofed the secure_url
 */
function verifySignature(publicId, version, signature) {
  const expectedSignature = cloudinary.utils.api_sign_request(
    { public_id: publicId, version },
    config.cloudinary.apiSecret
  );
  return expectedSignature === signature;
}

module.exports = {
  generateUploadSignature,
  generateAttachmentUploadSignature,
  generatePrivateDownloadUrl,
  deleteAsset,
  verifySignature
};
