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

  // To restrict the upload further, we could add 'tags', 'allowed_formats' etc. to the signature.
  const paramsToSign = {
    timestamp,
    folder
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, config.cloudinary.apiSecret);

  return {
    signature,
    timestamp,
    folder,
    apiKey: config.cloudinary.apiKey,
    cloudName: config.cloudinary.cloudName
  };
}

/**
 * Delete an asset from Cloudinary
 * @param {string} publicId The public ID of the asset
 */
async function deleteAsset(publicId) {
  if (!publicId) return;
  return new Promise((resolve, reject) => {
    cloudinary.uploader.destroy(publicId, (error, result) => {
      if (error) {
        logger.error('Failed to delete an asset from Cloudinary', error);
        return reject(error);
      }
      resolve(result);
    });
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
  deleteAsset,
  verifySignature
};
