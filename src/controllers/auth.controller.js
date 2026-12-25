const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const { verifyFirebaseToken } = require('../config/firebase');

const generateAccessToken = (userId, email, role) => {
  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';
  const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
  return jwt.sign({ userId, email, role }, secret, { expiresIn });
};

const generateRefreshToken = (userId) => {
  const secret = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_key';
  const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '30d';
  const jti = crypto.randomUUID();
  return jwt.sign({ userId, jti }, secret, { expiresIn });
};

// httpOnly cookie options
const accessTokenCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 15 * 60 * 1000 // 15 minutes
};

const refreshTokenCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
};

// POST /api/auth/signup
const signup = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required.'
      });
    }

    const emailTrimmed = email.toLowerCase().trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailTrimmed)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.'
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: emailTrimmed }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email already exists.'
      });
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const newUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email: emailTrimmed,
        password: hashedPassword,
        authProvider: 'local'
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true
      }
    });

    const accessToken = generateAccessToken(newUser.id, newUser.email, newUser.role);
    const refreshToken = generateRefreshToken(newUser.id);

    // Save refresh token in database
    await prisma.user.update({
      where: { id: newUser.id },
      data: { refreshToken }
    });

    // Set cookies
    res.cookie('token', accessToken, accessTokenCookieOptions);
    res.cookie('refreshToken', refreshToken, refreshTokenCookieOptions);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      data: {
        user: newUser,
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }

    const emailTrimmed = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: emailTrimmed }
    });

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    const accessToken = generateAccessToken(user.id, user.email, user.role);
    const refreshToken = generateRefreshToken(user.id);

    // Save refresh token in database
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken }
    });

    // Set cookies
    res.cookie('token', accessToken, accessTokenCookieOptions);
    res.cookie('refreshToken', refreshToken, refreshTokenCookieOptions);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
          authProvider: user.authProvider,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        },
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/refresh-token
const refreshAccessToken = async (req, res, next) => {
  try {
    let refreshToken = req.cookies?.refreshToken;

    if (!refreshToken && req.body?.refreshToken) {
      refreshToken = req.body.refreshToken;
    }

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token is required.'
      });
    }

    const refreshSecret = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_key';

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, refreshSecret);
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token. Please login again.'
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId }
    });

    if (!user || user.refreshToken !== refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Revoked or invalid refresh token. Please login again.'
      });
    }

    // Refresh Token Rotation: Generate new Access Token + new Refresh Token
    const newAccessToken = generateAccessToken(user.id, user.email, user.role);
    const newRefreshToken = generateRefreshToken(user.id);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: newRefreshToken }
    });

    res.cookie('token', newAccessToken, accessTokenCookieOptions);
    res.cookie('refreshToken', newRefreshToken, refreshTokenCookieOptions);

    return res.status(200).json({
      success: true,
      message: 'Access token refreshed successfully.',
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/logout
const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (refreshToken) {
      try {
        const refreshSecret = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_key';
        const decoded = jwt.verify(refreshToken, refreshSecret);
        await prisma.user.updateMany({
          where: { id: decoded.userId, refreshToken },
          data: { refreshToken: null }
        });
      } catch (err) {}
    }

    res.clearCookie('token', accessTokenCookieOptions);
    res.clearCookie('refreshToken', refreshTokenCookieOptions);

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully. All session cookies cleared.'
    });
  } catch (error) {
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.'
    });
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user
    }
  });
};

// PATCH /api/auth/fcm-token
const updateFcmToken = async (req, res, next) => {
  try {
    const { fcmToken } = req.body;

    if (!fcmToken || typeof fcmToken !== 'string' || !fcmToken.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Valid fcmToken is required'
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: { fcmToken: fcmToken.trim() },
      select: {
        id: true,
        name: true,
        email: true,
        fcmToken: true
      }
    });

    return res.status(200).json({
      success: true,
      message: 'FCM device token registered successfully',
      data: {
        userId: updatedUser.id,
        fcmToken: updatedUser.fcmToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/google
const googleAuth = async (req, res, next) => {
  try {
    const { idToken } = req.body;

    if (!idToken || typeof idToken !== 'string' || !idToken.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Google ID token (idToken) is required in request body.'
      });
    }

    let decoded;
    try {
      decoded = await verifyFirebaseToken(idToken.trim());
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired Google ID token.',
        error: err.message
      });
    }

    const { uid, email, name, picture } = decoded;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Google account does not have an associated email address.'
      });
    }

    const emailTrimmed = email.toLowerCase().trim();

    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: emailTrimmed },
          { firebaseUid: uid }
        ]
      }
    });

    if (user) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          firebaseUid: uid,
          avatar: picture || user.avatar,
          authProvider: user.authProvider === 'local' && !user.password ? 'google' : user.authProvider
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          authProvider: true,
          createdAt: true,
          updatedAt: true
        }
      });
    } else {
      user = await prisma.user.create({
        data: {
          name: name || emailTrimmed.split('@')[0],
          email: emailTrimmed,
          firebaseUid: uid,
          avatar: picture || null,
          authProvider: 'google',
          role: 'user'
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          authProvider: true,
          createdAt: true,
          updatedAt: true
        }
      });
    }

    const accessToken = generateAccessToken(user.id, user.email, user.role);
    const refreshToken = generateRefreshToken(user.id);

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken }
    });

    res.cookie('token', accessToken, accessTokenCookieOptions);
    res.cookie('refreshToken', refreshToken, refreshTokenCookieOptions);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully with Google.',
      data: {
        user,
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/auth/profile-photo
const updateProfilePhoto = async (req, res, next) => {
  try {
    const avatarUrl =
      req.file?.path ||
      req.files?.profilePhoto?.[0]?.path ||
      req.files?.avatar?.[0]?.path ||
      req.body?.avatarUrl ||
      req.body?.avatar ||
      req.body?.profilePhoto;

    if (!avatarUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload an image file (field: profilePhoto or avatar) or provide an avatar URL.'
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: { avatar: avatarUrl },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        createdAt: true,
        updatedAt: true
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      data: {
        user: updatedUser
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  signup,
  login,
  logout,
  getMe,
  updateFcmToken,
  googleAuth,
  refreshAccessToken,
  updateProfilePhoto
};
