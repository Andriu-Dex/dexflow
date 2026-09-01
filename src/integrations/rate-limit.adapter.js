const { Redis } = require('@upstash/redis');
const config = require('../config/env');
const logger = require('../utils/logger');

let redisClient = null;

if (config.redis.url && config.redis.token) {
  redisClient = new Redis({
    url: config.redis.url,
    token: config.redis.token,
  });
} else {
  logger.warn('Redis configuration is missing; distributed rate limiting is unavailable');
}

/**
 * Increment the count for a given key and set an expiry window.
 * @param {string} key Identifier for the rate limit (e.g. rate-limit:login:192.168.1.1)
 * @param {number} windowSeconds Time window in seconds
 * @returns {Promise<number>} Current count within the window
 */
async function increment(key, windowSeconds) {
  if (!redisClient) {
    return 1; // Fallback to always allow if redis is not configured
  }

  // Use a pipeline to increment and set expiry atomically
  const pipeline = redisClient.pipeline();
  pipeline.incr(key);
  pipeline.expire(key, windowSeconds);
  const results = await pipeline.exec();
  
  return results[0]; // The result of incr
}

module.exports = {
  increment
};
