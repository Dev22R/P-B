const ApiError = require('../../utils/apiError');

const validatePurchaseInput = (req, res, next) => {
  const { bookId, days } = req.body;

  if (!bookId || typeof bookId !== 'string' || !bookId.trim()) {
    return next(new ApiError(400, 'Valid bookId is required'));
  }

  let parsedDays = 1;
  if (days !== undefined) {
    parsedDays = parseInt(days, 10);
    if (isNaN(parsedDays) || parsedDays < 1) {
      return next(new ApiError(400, 'Days must be a positive integer (at least 1 day)'));
    }
  }

  req.body.bookId = bookId.trim();
  req.body.days = parsedDays;

  next();
};

module.exports = {
  validatePurchaseInput
};
