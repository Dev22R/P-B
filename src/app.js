const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const apiRoutes = require('./routes');
const { getHealthStatus } = require('./controllers/health.controller');
const { errorHandler, notFoundHandler } = require('./middlewares/error.middleware');
const { requestLogger } = require('./middlewares/logger.middleware');
const { apiLimiter } = require('./middlewares/rateLimit.middleware');
const helmet = require('helmet');
const requestId = require('./middlewares/requestId.middleware');
const compression = require('compression');
const app = express();

// Middlewares
app.use(compression());

app.use(requestId);
app.use(cors({
  origin: process.env.CLIENT_URL || true, // Supports frontend domains with credentials
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(requestLogger);
app.use(helmet());

// Direct root and health check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Backend API is running successfully with Prisma & PostgreSQL.',
    endpoints: {
      version: 'v1',
      baseUrl: '/api/v1',
      health: '/health or /api/v1/health',
      signup: 'POST /api/v1/auth/signup',
      login: 'POST /api/v1/auth/login',
      googleAuth: 'POST /api/v1/auth/google',
      refreshToken: 'POST /api/v1/auth/refresh-token',
      logout: 'POST /api/v1/auth/logout',
      me: 'GET /api/v1/auth/me (Bearer Token required)',
      updateProfilePhoto: 'PATCH /api/v1/auth/profile-photo (multipart/form-data with profilePhoto/avatar)',
      upload: 'POST /api/v1/upload (multipart/form-data with file)',
      books: {
        create: 'POST /api/v1/books',
        getAll: 'GET /api/v1/books',
        getById: 'GET /api/v1/books/:id',
        update: 'PATCH /api/v1/books/:id',
        delete: 'DELETE /api/v1/books/:id'
      },
      purchases: {
        buy: 'POST /api/v1/purchases',
        myPurchases: 'GET /api/v1/purchases/my',
        bookPurchases: 'GET /api/v1/purchases/book/:bookId'
      },
      notifications: {
        myNotifications: 'GET /api/v1/notifications',
        markAllRead: 'PATCH /api/v1/notifications/read-all',
        markRead: 'PATCH /api/v1/notifications/:id/read'
      },
      auditLogs: {
        getAll: 'GET /api/v1/audit-logs (Admin only)',
        getById: 'GET /api/v1/audit-logs/:id (Admin only)'
      },
      compatibility: 'All endpoints are also accessible at /api/... for backward compatibility.'
    }
  });
});

app.get('/health',apiLimiter, getHealthStatus);

// API Routes
app.use('/api', apiRoutes);
// app.use('/api', apiLimiter);
// Error Handling Middlewares
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
