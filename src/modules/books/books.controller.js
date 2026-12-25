const booksService = require('./books.service');
const ApiResponse = require('../../utils/apiResponse');

const createBook = async (req, res, next) => {
  try {
    const bookData = { ...req.body };

    // Support file uploads via Multer + Cloudinary
    if (req.files?.poster?.[0]?.path) {
      bookData.posterUrl = req.files.poster[0].path;
    }
    if (req.files?.pdf?.[0]?.path) {
      bookData.pdfUrl = req.files.pdf[0].path;
    }

    const book = await booksService.createBook(bookData, req.user?.id, req.ip);
    new ApiResponse(201, 'Book created successfully', book).send(res);
  } catch (error) {
    next(error);
  }
};

const getAllBooks = async (req, res, next) => {
  try {
    const result = await booksService.getAllBooks(req.query);
    new ApiResponse(200, 'Books fetched successfully', result.books, result.pagination).send(res);
  } catch (error) {
    next(error);
  }
};

const getBookById = async (req, res, next) => {
  try {
    const book = await booksService.getBookById(req.params.id, req.user);
    new ApiResponse(200, 'Book fetched successfully', book).send(res);
  } catch (error) {
    next(error);
  }
};

const updateBook = async (req, res, next) => {
  try {
    const updateData = { ...req.body };

    // Support file uploads via Multer + Cloudinary
    if (req.files?.poster?.[0]?.path) {
      updateData.posterUrl = req.files.poster[0].path;
    }
    if (req.files?.pdf?.[0]?.path) {
      updateData.pdfUrl = req.files.pdf[0].path;
    }

    const updatedBook = await booksService.updateBook(req.params.id, updateData, req.user, req.ip);
    new ApiResponse(200, 'Book updated successfully', updatedBook).send(res);
  } catch (error) {
    next(error);
  }
};

const deleteBook = async (req, res, next) => {
  try {
    await booksService.deleteBook(req.params.id, req.user, req.ip);
    new ApiResponse(200, 'Book deleted successfully').send(res);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBook,
  getAllBooks,
  getBookById,
  updateBook,
  deleteBook
};
