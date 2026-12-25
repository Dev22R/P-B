const notificationsService = require('./notifications.service');
const ApiResponse = require('../../utils/apiResponse');
const prisma = require('../../config/db');
const { sendPushNotification } = require('../../config/firebase');

const getMyNotifications = async (req, res, next) => {
  try {
    const result = await notificationsService.getMyNotifications(req.user.id, req.query);
    new ApiResponse(
      200,
      'Notifications fetched successfully',
      {
        unreadCount: result.unreadCount,
        notifications: result.notifications
      },
      result.pagination
    ).send(res);
  } catch (error) {
    next(error);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const updated = await notificationsService.markAsRead(req.params.id, req.user.id);
    new ApiResponse(200, 'Notification marked as read', updated).send(res);
  } catch (error) {
    next(error);
  }
};

const markAllAsRead = async (req, res, next) => {
  try {
    const result = await notificationsService.markAllAsRead(req.user.id);
    new ApiResponse(200, 'All notifications marked as read', result).send(res);
  } catch (error) {
    next(error);
  }
};

const sendTestPush = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { fcmToken: true, name: true }
    });

    if (!user?.fcmToken) {
      return res.status(400).json({
        success: false,
        message: 'No FCM token found for your account. Please call PATCH /api/auth/fcm-token first.'
      });
    }

    const pushResult = await sendPushNotification(user.fcmToken, {
      title: 'FCM Push Test 🚀',
      body: `Hey ${user.name}, your Firebase push notifications are working smoothly!`,
      data: { type: 'TEST_PUSH' }
    });

    return res.status(200).json({
      success: true,
      message: 'Test push notification dispatched successfully',
      result: pushResult
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  sendTestPush
};

