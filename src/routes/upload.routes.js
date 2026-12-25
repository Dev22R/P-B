const express = require('express');
const router = express.Router();
const { upload } = require('../config/cloudinary');
const { authenticate } = require('../middlewares/auth.middleware');
const ApiResponse = require('../utils/apiResponse');

// POST /api/v1/upload
router.post('/', authenticate, upload.single('file'), (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file provided. Please upload a file with field name "file".'
      });
    }

    new ApiResponse(200, 'File uploaded to Cloudinary successfully', {
      url: req.file.path,
      originalName: req.file.originalname,
      format: req.file.format,
      mimetype: req.file.mimetype,
      size: req.file.size
    }).send(res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

