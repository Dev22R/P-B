const jwt = require('jsonwebtoken');
const prisma = require('../config/db');

const authenticate = async (req, res, next) => {
  try {
    // 1. Check token in httpOnly cookie first, then fallback to Authorization header
    let token = req.cookies?.token;

    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No authentication token provided (cookie or Bearer header missing).'
      });
    }

    const jwtSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';

    let decoded;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch (err) {
      // Seamless silent refresh: if access token expired, check refreshToken
      if (err.name === 'TokenExpiredError') {
        const refreshToken = req.cookies?.refreshToken || req.headers['x-refresh-token'];

        if (refreshToken) {
          try {
            const refreshSecret = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_key';
            const refreshDecoded = jwt.verify(refreshToken, refreshSecret);

            const userWithToken = await prisma.user.findUnique({
              where: { id: refreshDecoded.userId }
            });

            if (userWithToken && userWithToken.refreshToken === refreshToken) {
              const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
              const newAccessToken = jwt.sign(
                { userId: userWithToken.id, email: userWithToken.email, role: userWithToken.role },
                jwtSecret,
                { expiresIn }
              );

              // Update access token cookie
              res.cookie('token', newAccessToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
                maxAge: 15 * 60 * 1000
              });

              // Header for mobile / API clients
              res.setHeader('x-access-token-refreshed', 'true');
              res.setHeader('x-new-access-token', newAccessToken);

              const { password, refreshToken: _, ...userSafe } = userWithToken;
              req.user = userSafe;
              return next();
            }
          } catch (refreshErr) {
            // Refresh token expired or revoked, fall through to 401
          }
        }

        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Access token expired. Please refresh your token or log in again.'
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token.'
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true
      }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User belonging to this token no longer exists.'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.token;

    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      return next();
    }

    const jwtSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';

    try {
      const decoded = jwt.verify(token, jwtSecret);
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true
        }
      });

      if (user) {
        req.user = user;
      }
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        const refreshToken = req.cookies?.refreshToken || req.headers['x-refresh-token'];
        if (refreshToken) {
          try {
            const refreshSecret = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_key';
            const refreshDecoded = jwt.verify(refreshToken, refreshSecret);
            const userWithToken = await prisma.user.findUnique({ where: { id: refreshDecoded.userId } });

            if (userWithToken && userWithToken.refreshToken === refreshToken) {
              const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
              const newAccessToken = jwt.sign(
                { userId: userWithToken.id, email: userWithToken.email, role: userWithToken.role },
                jwtSecret,
                { expiresIn }
              );
              res.cookie('token', newAccessToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
                maxAge: 15 * 60 * 1000
              });
              const { password, refreshToken: _, ...userSafe } = userWithToken;
              req.user = userSafe;
            }
          } catch (e) {}
        }
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access forbidden: Insufficient permissions.'
      });
    }
    next();
  };
};

module.exports = { authenticate, optionalAuth, authorize };
