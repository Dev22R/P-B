const express = require('express');
const router = express.Router();
const {
  createBook,
  getAllBooks,
  getBookById,
  updateBook,
  deleteBook
} = require('./books.controller');
const {
  validateBook,
  validateUpdateBook,
  validateBookId
} = require('./books.middleware');
const { authenticate, optionalAuth } = require('../../middlewares/auth.middleware');
const { upload } = require('../../config/cloudinary');

const bookUploadFields = upload.fields([
  { name: 'poster', maxCount: 1 },
  { name: 'pdf', maxCount: 1 }
]);

router.post('/', authenticate, bookUploadFields, validateBook, createBook);
router.get('/', getAllBooks);
router.get('/:id', optionalAuth, validateBookId, getBookById);
router.patch('/:id', authenticate, bookUploadFields, validateBookId, validateUpdateBook, updateBook);
router.delete('/:id', authenticate, validateBookId, deleteBook);

module.exports = router;
