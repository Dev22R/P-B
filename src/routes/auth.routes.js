const express = require('express');
const router = express.Router();
const {
  signup,
  login,
  logout,
  getMe,
  updateFcmToken,
  googleAuth,
  refreshAccessToken,
  updateProfilePhoto
} = require('../controllers/auth.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const { authLimiter } = require('../middlewares/rateLimit.middleware');
const { upload } = require('../config/cloudinary');

const avatarUpload = upload.fields([
  { name: 'profilePhoto', maxCount: 1 },
  { name: 'avatar', maxCount: 1 }
]);

router.post('/signup', authLimiter, signup);
router.post('/login', authLimiter, login);
router.post('/google', authLimiter, googleAuth);
router.post('/refresh-token', authLimiter, refreshAccessToken);
router.post('/logout', logout);
router.get('/me', authenticate, getMe);
router.patch('/fcm-token', authenticate, updateFcmToken);
router.patch('/profile-photo', authenticate, avatarUpload, updateProfilePhoto);

module.exports = router;
