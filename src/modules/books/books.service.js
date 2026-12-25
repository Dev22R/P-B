const prisma = require('../../config/db');
const ApiError = require('../../utils/apiError');
const { redis, clearCachePattern } = require('../../config/redis');
const { logAction } = require('../auditLogs/auditLogs.service');

const createBook = async (data, userId = null, ipAddress = null) => {
  const newBook = await prisma.book.create({
    data: {
      name: data.name,
      price: data.price,
      ...(data.posterUrl && { posterUrl: data.posterUrl }),
      ...(data.pdfUrl && { pdfUrl: data.pdfUrl }),
      ...(userId && { userId })
    },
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

  // Invalidate cached books list
  await clearCachePattern('books:*');

  // Record audit log
  await logAction({
    userId,
    action: 'CREATE_BOOK',
    entity: 'Book',
    entityId: newBook.id,
    metadata: {
      name: newBook.name,
      price: newBook.price,
      posterUrl: newBook.posterUrl,
      pdfUrl: newBook.pdfUrl
    },
    ipAddress
  });

  return newBook;
};

const getAllBooks = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const { search, minPrice, maxPrice, sortBy, sortOrder } = query;

  const allowedSortFields = ['createdAt', 'price', 'name'];
  const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
  const validSortOrder = sortOrder?.toLowerCase() === 'asc' ? 'asc' : 'desc';

  // 1. Build deterministic cache key
  const cacheKey = `books:list:${JSON.stringify({
    page,
    limit,
    search: search ? search.trim() : '',
    minPrice: minPrice || '',
    maxPrice: maxPrice || '',
    sortBy: validSortBy,
    sortOrder: validSortOrder
  })}`;

  // 2. Check Redis cache first (Cache-Aside pattern)
  try {
    const cachedData = await redis.get(cacheKey);
    if (cachedData) {
      return JSON.parse(cachedData);
    }
  } catch (err) {
    // If Redis is temporarily down, fallback to DB without crashing
  }

  // 3. Cache Miss: Fetch from PostgreSQL database
  const where = {};

  if (search && search.trim()) {
    where.name = {
      contains: search.trim(),
      mode: 'insensitive'
    };
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {};
    if (minPrice && !isNaN(minPrice)) {
      where.price.gte = parseFloat(minPrice);
    }
    if (maxPrice && !isNaN(maxPrice)) {
      where.price.lte = parseFloat(maxPrice);
    }
  }

  const [total, books] = await Promise.all([
    prisma.book.count({ where }),
    prisma.book.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        [validSortBy]: validSortOrder
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    })
  ]);

  const result = {
    books,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  };

  // 4. Save to Redis with 5 minutes (300 seconds) expiration TTL
  try {
    await redis.setex(cacheKey, 300, JSON.stringify(result));
  } catch (err) {
    // Non-blocking write error
  }

  return result;
};

const getBookById = async (id, requestingUser = null) => {
  const book = await prisma.book.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true
        }
      },
      purchases: {
        select: {
          id: true,
          days: true,
          pricePerDay: true,
          totalAmount: true,
          startsAt: true,
          expiresAt: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      }
    }
  });

  if (!book) {
    throw new ApiError(404, 'Book not found');
  }

  const isCreatorOrAdmin =
    requestingUser &&
    (requestingUser.role === 'admin' || (book.userId && book.userId === requestingUser.id));

  if (isCreatorOrAdmin) {
    const now = new Date();
    let activeRentalsCount = 0;
    const totalEarnings = book.purchases.reduce((sum, p) => sum + p.totalAmount, 0);

    const formattedPurchases = book.purchases.map((p) => {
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
        status: isCurrentlyActive ? 'active' : 'expired'
      };
    });

    return {
      id: book.id,
      name: book.name,
      pricePerDay: book.price,
      author: book.user,
      createdAt: book.createdAt,
      updatedAt: book.updatedAt,
      analytics: {
        totalPurchases: book.purchases.length,
        activeRentals: activeRentalsCount,
        totalEarnings
      },
      purchases: formattedPurchases
    };
  }

  const { purchases, ...publicBook } = book;
  return {
    ...publicBook,
    pricePerDay: publicBook.price
  };
};

const updateBook = async (id, data, user = null, ipAddress = null) => {
  const book = await getBookById(id);

  if (user && book.userId && book.userId !== user.id && user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to modify this book');
  }

  const updatedBook = await prisma.book.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.posterUrl !== undefined && { posterUrl: data.posterUrl }),
      ...(data.pdfUrl !== undefined && { pdfUrl: data.pdfUrl })
    },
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

  // Invalidate cached books list
  await clearCachePattern('books:*');

  // Record audit log
  await logAction({
    userId: user?.id,
    action: 'UPDATE_BOOK',
    entity: 'Book',
    entityId: updatedBook.id,
    metadata: {
      previous: {
        name: book.name,
        price: book.pricePerDay || book.price,
        posterUrl: book.posterUrl,
        pdfUrl: book.pdfUrl
      },
      updated: {
        name: updatedBook.name,
        price: updatedBook.price,
        posterUrl: updatedBook.posterUrl,
        pdfUrl: updatedBook.pdfUrl
      }
    },
    ipAddress
  });

  return updatedBook;
};

const deleteBook = async (id, user = null, ipAddress = null) => {
  const book = await getBookById(id);

  if (user && book.userId && book.userId !== user.id && user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to delete this book');
  }

  const deletedBook = await prisma.book.delete({
    where: { id }
  });

  // Invalidate cached books list
  await clearCachePattern('books:*');

  // Record audit log
  await logAction({
    userId: user?.id,
    action: 'DELETE_BOOK',
    entity: 'Book',
    entityId: id,
    metadata: {
      deletedBook: {
        id: book.id,
        name: book.name,
        price: book.pricePerDay || book.price,
        posterUrl: book.posterUrl,
        pdfUrl: book.pdfUrl,
        userId: book.userId
      }
    },
    ipAddress
  });

  return deletedBook;
};

module.exports = {
  createBook,
  getAllBooks,
  getBookById,
  updateBook,
  deleteBook
};
