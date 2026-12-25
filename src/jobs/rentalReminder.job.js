const cron = require('node-cron');
const prisma = require('../config/db');
const notificationsService = require('../modules/notifications/notifications.service');

const checkRentalReminders = async () => {
  try {
    const now = new Date();

    // Check purchases expiring soon or recently expired within the last 2 hours
    const purchases = await prisma.purchase.findMany({
      where: {
        expiresAt: {
          gt: new Date(now.getTime() - 2 * 60 * 60 * 1000)
        }
      },
      include: {
        book: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    for (const purchase of purchases) {
      const msLeft = new Date(purchase.expiresAt) - now;
      const hoursLeft = msLeft / (1000 * 60 * 60);

      // 1. Expired (time ended)
      if (hoursLeft <= 0) {
        await notificationsService.createNotification({
          userId: purchase.userId,
          title: 'Rental Expired ⏳',
          message: `Your rental access for "${purchase.book.name}" has expired. You can rent it again from the catalog.`,
          type: 'RENTAL_EXPIRED',
          referenceId: purchase.id
        });
        continue;
      }

      // 2. 2 Hours Left
      if (hoursLeft <= 2) {
        await notificationsService.createNotification({
          userId: purchase.userId,
          title: 'Urgent: 2 Hours Left! ⏰',
          message: `Your access to "${purchase.book.name}" expires in less than 2 hours.`,
          type: 'RENTAL_2H',
          referenceId: purchase.id
        });
        continue;
      }

      // 3. 6 Hours Left
      if (hoursLeft <= 6) {
        await notificationsService.createNotification({
          userId: purchase.userId,
          title: 'Reminder: 6 Hours Left! 📖',
          message: `You have 6 hours left to read "${purchase.book.name}".`,
          type: 'RENTAL_6H',
          referenceId: purchase.id
        });
        continue;
      }

      // 4. 1 Day (24 Hours) Left
      if (hoursLeft <= 24) {
        await notificationsService.createNotification({
          userId: purchase.userId,
          title: 'Reminder: 1 Day Left! 📅',
          message: `Your rental access for "${purchase.book.name}" will expire in 24 hours.`,
          type: 'RENTAL_24H',
          referenceId: purchase.id
        });
      }
    }
  } catch (error) {
    console.error('Error running rental reminder cron job:', error.message);
  }
};

const startRentalReminderJob = () => {
  // Runs every 5 minutes in background
  cron.schedule('*/5 * * * *', () => {
    checkRentalReminders();
  });
  console.log('Rental reminder cron job scheduled (runs every 5 minutes).');
};

module.exports = {
  startRentalReminderJob,
  checkRentalReminders
};

