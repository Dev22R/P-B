require('dotenv').config();
const app = require('./src/app');
const prisma = require('./src/config/db');
const { redis } = require('./src/config/redis');
const logger = require('./src/config/logger');
const { startRentalReminderJob } = require('./src/jobs/rentalReminder.job');

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, async () => {
  logger.info(`Server listening on http://localhost:${PORT}`);

  try {
    await prisma.$connect();
    logger.info('PostgreSQL connected successfully via Prisma.');
    // Start background cron jobs
    startRentalReminderJob();
  } catch (error) {
    logger.error('Failed to connect to PostgreSQL database', { error: error.message });
    logger.error('Please check your DATABASE_URL in .env file.');
  }
});

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    await redis.quit().catch(() => {});
    logger.info('Database & Redis connections closed. Process terminated.');
    process.exit(0);
  });
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
