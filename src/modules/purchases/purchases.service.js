const prisma = require('../../config/db');
const ApiError = require('../../utils/apiError');
const notificationsService = require('../notifications/notifications.service');

const createPurchase = async (userId, bookId, days = 1) => {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: {
      id: true,
      name: true,
      price: true,
      userId: true
    }
  });

  if (!book) {
    throw new ApiError(404, 'Book not found');
  }

  if (book.userId && book.userId === userId) {
    throw new ApiError(400, 'You cannot purchase your own book');
  }

  const now = new Date();

  // Check if user already has an active, unexpired rental
  const activeRental = await prisma.purchase.findFirst({
    where: {
      userId,
      bookId,
      expiresAt: {
        gt: now
      }
    }
  });

  if (activeRental) {
    throw new ApiError(
      409,
      `You already have active access to this book until ${activeRental.expiresAt.toISOString()}`
    );
  }

  const pricePerDay = book.price;
  const totalAmount = Math.round(pricePerDay * days * 100) / 100;

  const startsAt = new Date();
  const expiresAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);

  const purchase = await prisma.purchase.create({
    data: {
      userId,
      bookId,
      days,
      pricePerDay,
      totalAmount,
      startsAt,
      expiresAt
    },
    include: {
      book: {
        select: {
          id: true,
          name: true,
          price: true
        }
      }
    }
  });

  // Send instant purchase confirmation notification
  await notificationsService.createNotification({
    userId,
    title: 'Rental Confirmed! 📚',
    message: `You rented "${book.name}" for ${days} day(s). Access is valid until ${expiresAt.toLocaleString()}.`,
    type: 'PURCHASE_SUCCESS',
    referenceId: purchase.id
  });

  return {
    ...purchase,
    status: 'active',
    accessActive: true,
    remainingDays: days
  };
};

const getMyPurchases = async (userId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const now = new Date();
  const where = { userId };

  if (query.status === 'active') {
    where.expiresAt = { gt: now };
  } else if (query.status === 'expired') {
    where.expiresAt = { lte: now };
  }

  const [total, purchases] = await Promise.all([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        book: {
          select: {
            id: true,
            name: true,
            price: true,
            user: {
              select: {
                id: true,
                name: true,
                email: true
              }
            }
          }
        }
      }
    })
  ]);

  const formattedPurchases = purchases.map((p) => {
    const isCurrentlyActive = new Date(p.expiresAt) > now;
    const msLeft = new Date(p.expiresAt) - now;
    const hoursLeft = isCurrentlyActive ? Math.max(0, Math.round(msLeft / (1000 * 60 * 60))) : 0;
    const daysLeft = isCurrentlyActive ? Math.ceil(msLeft / (1000 * 60 * 60 * 24)) : 0;

    return {
      id: p.id,
      book: p.book,
      rentalDetails: {
        days: p.days,
        pricePerDay: p.pricePerDay,
        totalAmount: p.totalAmount,
        startsAt: p.startsAt,
        expiresAt: p.expiresAt,
        status: isCurrentlyActive ? 'active' : 'expired',
        accessActive: isCurrentlyActive,
        remainingDays: daysLeft,
        remainingHours: hoursLeft
      },
      createdAt: p.createdAt
    };
  });

  return {
    purchases: formattedPurchases,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  };
};

const getBookPurchases = async (bookId, user) => {
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: {
      id: true,
      name: true,
      price: true,
      userId: true
    }
  });

  if (!book) {
    throw new ApiError(404, 'Book not found');
  }

  if (book.userId !== user.id && user.role !== 'admin') {
    throw new ApiError(403, 'Only the author of this book can view purchase history');
  }

  const purchases = await prisma.purchase.findMany({
    where: { bookId },
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true
        }
      }
    }
  });

  const now = new Date();
  let activeRentalsCount = 0;
  const totalEarnings = purchases.reduce((sum, p) => sum + p.totalAmount, 0);

  const formattedPurchases = purchases.map((p) => {
    const isCurrentlyActive = new Date(p.expiresAt) > now;
    if (isCurrentlyActive) activeRentalsCount += 1;

    return {
      id: p.id,
      buyer: p.user,
      days: p.days,
      pricePerDay: p.pricePerDay,
      totalAmount: p.totalAmount,
      startsAt: p.startsAt,
      expiresAt: p.expiresAt,
      status: isCurrentlyActive ? 'active' : 'expired',
      createdAt: p.createdAt
    };
  });

  return {
    book: {
      id: book.id,
      name: book.name,
      pricePerDay: book.price
    },
    analytics: {
      totalPurchases: purchases.length,
      activeRentals: activeRentalsCount,
      totalEarnings
    },
    purchases: formattedPurchases
  };
};

module.exports = {
  createPurchase,
  getMyPurchases,
  getBookPurchases
};


