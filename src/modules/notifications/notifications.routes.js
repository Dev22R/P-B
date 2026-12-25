const express = require('express');
const router = express.Router();
const {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  sendTestPush
} = require('./notifications.controller');
const { authenticate } = require('../../middlewares/auth.middleware');

router.get('/', authenticate, getMyNotifications);
router.post('/test-push', authenticate, sendTestPush);
router.patch('/read-all', authenticate, markAllAsRead);
router.patch('/:id/read', authenticate, markAsRead);

module.exports = router;

