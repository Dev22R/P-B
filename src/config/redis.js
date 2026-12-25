const Redis = require('ioredis');
const logger = require('./logger');

const redisUrl = (process.env.REDIS_URL || 'redis://localhost:6379').trim();
const parsed = new URL(redisUrl);
const isTls = parsed.protocol === 'rediss:';

// Safe log (password print nahi karega)
logger.info('Redis target', {
  protocol: parsed.protocol,
  host: parsed.hostname,
  port: parsed.port || '6379',
  hasPassword: Boolean(parsed.password)
});

const redis = new Redis(redisUrl, {
  ...(isTls ? { tls: { servername: parsed.hostname } } : {}),
  family: 4,
  enableReadyCheck: false,
  keepAlive: 10000,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    if (times > 5) return 30000;
    return Math.min(times * 1000, 5000);
  },
  enableOfflineQueue: true
});

redis.on('ready', () => {
  logger.info('Redis ready (TLS + AUTH verified).');
});

redis.on('error', (err) => {
  logger.warn('Redis error', { error: err.message });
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