const cleanupRepository = require('../repositories/asset-cleanup.repository');
const cloudinaryAdapter = require('../integrations/cloudinary.adapter');
const logger = require('../utils/logger');

async function cleanupDeletedAssets(limit = 25) {
  const jobs = await cleanupRepository.claimJobs(limit);
  let deleted = 0;
  for (const job of jobs) {
    try {
      const result = await cloudinaryAdapter.deleteAsset(job.provider_key, {
        resource_type: job.resource_type, type: job.delivery_type, invalidate: true
      });
      if (!['ok', 'not found'].includes(result?.result)) throw new Error('Provider deletion failed');
      await cleanupRepository.completeJob(job.id);
      deleted++;
    } catch {
      await cleanupRepository.retryJob(job.id);
      logger.warn('Deleted asset cleanup scheduled for retry', { jobId: job.id });
    }
  }
  return deleted;
}

module.exports = { cleanupDeletedAssets };
