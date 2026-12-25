const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const healthRoutes = require('./health.routes');
const bookRoutes = require('../modules/books/books.routes');
const purchaseRoutes = require('../modules/purchases/purchases.routes');
const notificationRoutes = require('../modules/notifications/notifications.routes');
const auditLogRoutes = require('../modules/auditLogs/auditLogs.routes');
const uploadRoutes = require('./upload.routes');

// API Version 1 Router
const v1Router = express.Router();

v1Router.use('/health', healthRoutes);
v1Router.use('/auth', authRoutes);
v1Router.use('/books', bookRoutes);
v1Router.use('/purchases', purchaseRoutes);
v1Router.use('/notifications', notificationRoutes);
v1Router.use('/audit-logs', auditLogRoutes);
v1Router.use('/upload', uploadRoutes);

// Versioned routes: /api/v1/...
router.use('/v1', v1Router);

// Backward compatibility: /api/...
router.use('/', v1Router);

module.exports = router;
