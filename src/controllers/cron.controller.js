const userRepository = require('../repositories/users.repository');
const attachmentsService = require('../services/attachments.service');
const assetCleanupService = require('../services/asset-cleanup.service');
const config = require('../config/env');
const { UnauthorizedError } = require('../errors/AppError');

async function cleanup(req, res, next) {
  try {
    // Vercel Cron sends an authorization header that should match our CRON_SECRET
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${config.cron.secret}`) {
      throw new UnauthorizedError('Unauthorized cron request');
    }

    const [deletedTokens, deletedAttachments, deletedAssets] = await Promise.all([
      userRepository.cleanUpRevokedTokens(),
      attachmentsService.cleanupOrphans(),
      assetCleanupService.cleanupDeletedAssets()
    ]);
    
    return res.status(200).json({ 
      data: { 
        message: 'Cleanup successful',
        deletedTokens,
        deletedAttachments,
        deletedAssets
      } 
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  cleanup
};
