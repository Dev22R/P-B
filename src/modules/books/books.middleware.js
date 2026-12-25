const ApiError = require('../../utils/apiError');

const validateBook = (req, res, next) => {
  req.body = req.body || {};

  // Normalize keys in case accidental quotes or spaces were sent in form-data
  for (const key of Object.keys(req.body)) {
    const cleanKey = key.replace(/['"]/g, '').trim();
    if (cleanKey !== key && req.body[cleanKey] === undefined) {
      req.body[cleanKey] = req.body[key];
    }
  }

  let { name, price } = req.body;

  // Clean surrounding quotes if passed literally as "Rich Dad"
  if (typeof name === 'string') {
    name = name.replace(/^["']|["']$/g, '').trim();
    req.body.name = name;
  }

  if (typeof price === 'string') {
    price = price.replace(/^["']|["']$/g, '').trim();
    req.body.price = price;
  }

  if (!name || typeof name !== 'string' || !name.trim()) {
    return next(new ApiError(400, 'Book name is required'));
  }

  if (price === undefined || price === null || isNaN(price) || Number(price) < 0) {
    return next(new ApiError(400, 'A valid book price is required'));
  }

  req.body.name = name.trim();
  req.body.price = parseFloat(price);

  next();
};

const validateUpdateBook = (req, res, next) => {
  req.body = req.body || {};

  for (const key of Object.keys(req.body)) {
    const cleanKey = key.replace(/['"]/g, '').trim();
    if (cleanKey !== key && req.body[cleanKey] === undefined) {
      req.body[cleanKey] = req.body[key];
    }
  }

  let { name, price, posterUrl, pdfUrl } = req.body;
  const hasFiles = req.files && (req.files.poster?.length || req.files.pdf?.length);

  if (
    name === undefined &&
    price === undefined &&
    posterUrl === undefined &&
    pdfUrl === undefined &&
    !hasFiles
  ) {
    return next(new ApiError(400, 'At least one field (name, price, poster, or pdf) is required to update'));
  }

  if (name !== undefined) {
    if (typeof name === 'string') {
      name = name.replace(/^["']|["']$/g, '').trim();
      req.body.name = name;
    }
    if (!name || typeof name !== 'string') {
      return next(new ApiError(400, 'Book name must be a non-empty string'));
    }
  }

  if (price !== undefined) {
    if (typeof price === 'string') {
      price = price.replace(/^["']|["']$/g, '').trim();
    }
    if (isNaN(price) || Number(price) < 0) {
      return next(new ApiError(400, 'Book price must be a valid positive number'));
    }
    req.body.price = parseFloat(price);
  }

  next();
};

const validateBookId = (req, res, next) => {
  const { id } = req.params;

  if (!id || typeof id !== 'string' || !id.trim()) {
    return next(new ApiError(400, 'Invalid book id'));
  }

  next();
};

module.exports = {
  validateBook,
  validateUpdateBook,
  validateBookId
};
