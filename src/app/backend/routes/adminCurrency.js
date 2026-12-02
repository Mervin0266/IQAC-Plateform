'use strict';

const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const currencyController = require('../controllers/currencyController');

// Strictly restricted to authenticated Administrators / System Admins / IQAC Admins
router.use(auth);
router.use(authorize('admin'));

router.get('/rate', currencyController.getAdminCurrencyStatus);
router.post('/refresh', currencyController.refreshCurrencyRate);
router.post('/override', currencyController.setCurrencyOverride);
router.delete('/override', currencyController.clearCurrencyOverride);
router.get('/history', currencyController.getCurrencyHistory);

module.exports = router;
