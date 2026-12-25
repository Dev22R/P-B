const logger = require('../config/logger');

const errorHandler = (err, req, res, next) => {
  logger.error('Unhandled Error caught by error middleware', {
    message: err.message,
    stack: err.stack,
    code: err.code,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip
  });

  // Prisma unique constraint violation code
  if (err.code === 'P2002') {
    const target = err.meta?.target ? err.meta.target.join(', ') : 'field';
    return res.status(409).json({
      success: false,
      message: `A record with this ${target} already exists.`
    });
  }

  // Prisma record not found code
  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: err.meta?.cause || 'Requested record was not found.'
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
      requestId: req.id,
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

const notFoundHandler = (req, res) => {
  logger.warn(`Route not found: ${req.method} ${req.originalUrl}`, {
    ip: req.ip
  });

  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
};

module.exports = { errorHandler, notFoundHandler };
