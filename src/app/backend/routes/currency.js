'use strict';

const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const currencyController = require('../controllers/currencyController');

// Authenticated read-only lookup for effective USD/INR exchange rate
router.get('/rate', auth, currencyController.getEffectiveCurrencyRate);

module.exports = router;
