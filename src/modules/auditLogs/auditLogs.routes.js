const express = require('express');
const router = express.Router();
const { getAllAuditLogs, getAuditLogById } = require('./auditLogs.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');

// Audit log trails are restricted to authenticated administrators
router.use(authenticate, authorize('admin'));

router.get('/', getAllAuditLogs);
router.get('/:id', getAuditLogById);

module.exports = router;

