const Redis = require('ioredis');
const logger = require('./logger');

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    const delay = Math.min(times * 100, 3000);
    return delay;
  },
  enableOfflineQueue: true
});

redis.on('connect', () => {
  logger.info('Redis connected successfully.');
});

redis.on('error', (err) => {
  logger.warn('Redis connection issue (falling back to database)', {
    error: err.message
  });
});

const clearCachePattern = async (pattern) => {
  try {
    const keys = await redis.keys(pattern);
    if (keys && keys.length > 0) {
      await redis.del(...keys);
      logger.info(`Cleared ${keys.length} cached keys matching pattern: ${pattern}`);
    }
  } catch (err) {
    logger.warn(`Failed to clear cache pattern: ${pattern}`, { error: err.message });
  }
};

module.exports = {
  redis,
  clearCachePattern
};

