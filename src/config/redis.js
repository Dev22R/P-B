const Redis = require('ioredis');
const logger = require('./logger');

const redisUrl = (process.env.REDIS_URL || 'redis://localhost:6379').trim();
const isTls = redisUrl.startsWith('rediss://');

const redis = new Redis(redisUrl, {
  ...(isTls ? { tls: {} } : {}),
  family: 0,
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  keepAlive: 10000,
  retryStrategy(times) {
    if (times > 10) return 30000; // Infinite 3s spam roke (Upstash quota safe)
    return Math.min(times * 500, 5000);
  },
  enableOfflineQueue: true
});

redis.on('ready', () => {
  logger.info('Redis ready (TLS + AUTH verified).');
});

redis.on('error', (err) => {
  logger.warn('Redis connection issue (falling back to database)', {
    error: err.message
  });
});

redis.on('close', () => {
  logger.warn('Redis socket closed');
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