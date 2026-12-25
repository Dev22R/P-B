const prisma = require('../../config/db');
const logger = require('../../config/logger');
const ApiError = require('../../utils/apiError');

/**
 * Record a new audit log entry
 */
const logAction = async ({ userId = null, action, entity, entityId = null, metadata = null, ipAddress = null }) => {
  try {
    return await prisma.auditLog.create({
      data: {
        userId,
        action,
        entity,
        entityId: entityId ? String(entityId) : null,
        metadata: metadata || {},
        ipAddress: ipAddress ? String(ipAddress) : null
      }
    });
  } catch (err) {
    logger.warn('Failed to record audit log', {
      error: err.message,
      action,
      entity,
      entityId
    });
    return null;
  }
};

/**
 * Fetch paginated audit logs with optional filters
 */
const getAllAuditLogs = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const { action, entity, userId, startDate, endDate } = query;

  const where = {};

  if (action && action.trim()) {
    where.action = action.trim();
  }

  if (entity && entity.trim()) {
    where.entity = entity.trim();
  }

  if (userId && userId.trim()) {
    where.userId = userId.trim();
  }

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      where.createdAt.gte = new Date(startDate);
    }
    if (endDate) {
      where.createdAt.lte = new Date(endDate);
    }
  }

  const [total, auditLogs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: 'desc'
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            avatar: true
          }
        }
      }
    })
  ]);

  return {
    auditLogs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Fetch detailed audit log by ID with complete user and associated entity (e.g. book) details
 */
const getAuditLogById = async (id) => {
  const log = await prisma.auditLog.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          createdAt: true
        }
      }
    }
  });

  if (!log) {
    throw new ApiError(404, 'Audit log entry not found');
  }

  let entityDetails = null;

  // Enrich with full entity details (e.g., Book details)
  if (log.entity === 'Book' && log.entityId) {
    const book = await prisma.book.findUnique({
      where: { id: log.entityId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        purchases: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            days: true,
            pricePerDay: true,
            totalAmount: true,
            createdAt: true,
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
    });

    if (book) {
      entityDetails = {
        type: 'Book',
        existsInDb: true,
        data: book
      };
    } else {
      // If book was deleted, extract its historical snapshot from metadata
      entityDetails = {
        type: 'Book',
        existsInDb: false,
        note: 'This book has been deleted from active database records.',
        historicalData: log.metadata?.deletedBook || log.metadata?.old || log.metadata
      };
    }
  } else if (log.entity === 'Purchase' && log.entityId) {
    const purchase = await prisma.purchase.findUnique({
      where: { id: log.entityId },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        },
        book: {
          select: { id: true, name: true, price: true }
        }
      }
    });

    if (purchase) {
      entityDetails = {
        type: 'Purchase',
        existsInDb: true,
        data: purchase
      };
    }
  }

  return {
    ...log,
    entityDetails
  };
};

module.exports = {
  logAction,
  getAllAuditLogs,
  getAuditLogById
};

