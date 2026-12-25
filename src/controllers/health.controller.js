const prisma = require('../config/db');

const getHealthStatus = async (req, res, next) => {
  try {
    let dbStatus = 'disconnected';
    let dbError = null;

    try {
      // Test database connectivity
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
    } catch (err) {
      dbError = err.message;
    }

    const healthData = {
      status: dbStatus === 'connected' ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: {
        server: 'online',
        database: {
          status: dbStatus,
          provider: 'PostgreSQL',
          ...(dbError && { error: dbError })
        }
      }
    };

    const httpCode = dbStatus === 'connected' ? 200 : 503;
    return res.status(httpCode).json({
      success: dbStatus === 'connected',
      data: healthData
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getHealthStatus };
