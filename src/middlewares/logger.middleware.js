const logger = require('../config/logger');

// Remove sensitive info (passwords, tokens) before logging request body
const sanitizeBody = (body) => {
  if (!body || typeof body !== 'object') return body;
  const sanitized = { ...body };
  const sensitiveKeys = ['password', 'confirmPassword', 'token', 'refreshToken', 'idToken', 'secret'];
  for (const key of sensitiveKeys) {
    if (sanitized[key]) {
      sanitized[key] = '***REDACTED***';
    }
  }
  return sanitized;
};

const requestLogger = (req, res, next) => {
  const start = Date.now();
  const { method, originalUrl } = req;

  // Intercept res.json to log response with metadata
  const originalJson = res.json;

  res.json = function (body) {
    const duration = Date.now() - start;
    const status = res.statusCode;

    const logMeta = {
        requestId: req.id,
      status,
      duration: `${duration}ms`,
      ip: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress
    };

    if (req.body && Object.keys(req.body).length > 0) {
      logMeta.body = sanitizeBody(req.body);
    }

    const logMessage = `${method} ${originalUrl}`;

    if (status >= 500) {
      logger.error(logMessage, logMeta);
    } else if (status >= 400) {
      logger.warn(logMessage, logMeta);
    } else {
      logger.info(logMessage, logMeta);
    }

    return originalJson.call(this, body);
  };

  next();
};

module.exports = { requestLogger };
