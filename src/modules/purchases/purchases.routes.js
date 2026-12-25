const express = require('express');
const router = express.Router();
const { buyBook, getMyPurchases, getBookPurchases } = require('./purchases.controller');
const { validatePurchaseInput } = require('./purchases.middleware');
const { authenticate } = require('../../middlewares/auth.middleware');

router.post('/', authenticate, validatePurchaseInput, buyBook);
router.get('/my', authenticate, getMyPurchases);
router.get('/book/:bookId', authenticate, getBookPurchases);

module.exports = router;

