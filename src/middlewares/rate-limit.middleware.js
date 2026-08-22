const { increment } = require('../integrations/rate-limit.adapter');
const { RateLimitError } = require('../errors/AppError');

/**
 * Creates a rate limiting middleware
 * @param {string} prefix Key prefix (e.g. 'login', 'register')
 * @param {number} maxRequests Maximum allowed requests in the time window
 * @param {number} windowSeconds Time window in seconds
 */
function rateLimit(prefix, maxRequests = 10, windowSeconds = 60) {
  return async (req, res, next) => {
    try {
      // Use IP for general limit, but add email if available to limit account enumeration/brute force
      const identifier = req.body?.email ? req.body.email.toLowerCase() : req.ip;
      const key = `rate-limit:${prefix}:${identifier}`;
      
      const currentCount = await increment(key, windowSeconds);

      if (currentCount > maxRequests) {
        throw new RateLimitError('Demasiados intentos. Por favor, inténtalo de nuevo más tarde.');
      }
      
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = rateLimit;
