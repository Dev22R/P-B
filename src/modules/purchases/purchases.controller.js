const purchasesService = require('./purchases.service');
const ApiResponse = require('../../utils/apiResponse');

const buyBook = async (req, res, next) => {
  try {
    const purchase = await purchasesService.createPurchase(
      req.user.id,
      req.body.bookId,
      req.body.days
    );
    new ApiResponse(201, 'Book rented successfully', purchase).send(res);
  } catch (error) {
    next(error);
  }
};

const getMyPurchases = async (req, res, next) => {
  try {
    const result = await purchasesService.getMyPurchases(req.user.id, req.query);
    new ApiResponse(200, 'Purchases fetched successfully', result.purchases, result.pagination).send(res);
  } catch (error) {
    next(error);
  }
};

const getBookPurchases = async (req, res, next) => {
  try {
    const result = await purchasesService.getBookPurchases(req.params.bookId, req.user);
    new ApiResponse(200, 'Book buyers fetched successfully', result).send(res);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  buyBook,
  getMyPurchases,
  getBookPurchases
};

