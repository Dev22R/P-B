const prisma = require('../../config/db');
const ApiError = require('../../utils/apiError');
const { sendPushNotification } = require('../../config/firebase');

const createNotification = async ({ userId, title, message, type, referenceId = null }) => {
  try {
    // Check if a notification of this type already exists for this reference (prevents DB error log)
    if (referenceId) {
      const existing = await prisma.notification.findUnique({
        where: {
          referenceId_type: {
            referenceId,
            type
          }
        }
      });

      if (existing) {
        return null;
      }
    }

    const notification = await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        type,
        referenceId
      }
    });

    // Trigger live FCM Push Notification if user has a registered device token
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { fcmToken: true }
    });

    if (user?.fcmToken) {
      await sendPushNotification(user.fcmToken, {
        title,
        body: message,
        data: {
          type,
          notificationId: notification.id,
          ...(referenceId && { referenceId })
        }
      });
    }

    return notification;
  } catch (error) {
    if (error.code === 'P2002') {
      return null;
    }
    throw error;
  }
};

const getMyNotifications = async (userId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const where = { userId };

  if (query.isRead !== undefined) {
    where.isRead = query.isRead === 'true';
  }

  const [total, unreadCount, notifications] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.notification.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' }
    })
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  };
};

const markAsRead = async (notificationId, userId) => {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId }
  });

  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  if (notification.userId !== userId) {
    throw new ApiError(403, 'Unauthorized access to this notification');
  }

  return await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true }
  });
};

const markAllAsRead = async (userId) => {
  await prisma.notification.updateMany({
    where: {
      userId,
      isRead: false
    },
    data: { isRead: true }
  });

  return { message: 'All notifications marked as read' };
};

module.exports = {
  createNotification,
  getMyNotifications,
  markAsRead,
  markAllAsRead
};
