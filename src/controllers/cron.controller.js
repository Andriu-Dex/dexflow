const userRepository = require('../repositories/users.repository');
const config = require('../config/env');
const { UnauthorizedError } = require('../errors/AppError');

async function cleanup(req, res, next) {
  try {
    // Vercel Cron sends an authorization header that should match our CRON_SECRET
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${config.cron.secret}`) {
      throw new UnauthorizedError('Unauthorized cron request');
    }

    const deletedCount = await userRepository.cleanUpRevokedTokens();
    
    return res.status(200).json({ 
      data: { 
        message: 'Cleanup successful', 
        deletedCount 
      } 
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  cleanup
};
