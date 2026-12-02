'use strict';

/**
 * Central Currency Rate Controller
 * Exposes authenticated rate lookup (/api/currency/rate) and admin-only
 * refresh, time-bounded manual override, and history audit endpoints (/api/admin/currency/*).
 */

const {
  currencyRateService,
  CurrencyUnavailableError,
  CurrencyValidationError
} = require('../services/currencyRateService');

exports.getEffectiveCurrencyRate = async (req, res) => {
  try {
    const data = await currencyRateService.getEffectiveExchangeRate();
    return res.json({
      success: true,
      data: {
        available: true,
        ...data
      }
    });
  } catch (error) {
    if (error instanceof CurrencyUnavailableError) {
      return res.status(503).json({
        success: false,
        code: error.code,
        message: error.message,
        data: {
          available: false,
          baseCurrency: 'USD',
          targetCurrency: 'INR',
          exchangeRate: null,
          status: 'unavailable',
          ...(error.details || {})
        }
      });
    }
    console.error('[CurrencyController] Error getting effective currency rate:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_LOOKUP_FAILED',
      message: 'Failed to retrieve central currency exchange rate.'
    });
  }
};

exports.getAdminCurrencyStatus = async (req, res) => {
  try {
    const status = await currencyRateService.getRateStatus();
    return res.json({
      success: true,
      data: status
    });
  } catch (error) {
    console.error('[CurrencyController] Error loading admin currency status:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_STATUS_FAILED',
      message: 'Failed to load currency management diagnostics.'
    });
  }
};

exports.refreshCurrencyRate = async (req, res) => {
  try {
    const respectSchedule = Boolean(req.body && req.body.respectSchedule === true);
    const result = await currencyRateService.refreshRate({
      force: !respectSchedule,
      triggeredBy: 'manual_admin',
      actorUser: req.user || null
    });

    if (result.failed) {
      return res.status(result.error?.statusCode || 502).json({
        success: false,
        code: result.error?.code || 'PROVIDER_REFRESH_FAILED',
        message: result.error?.message || 'Failed to refresh exchange rate from ExchangeRate-API.',
        fallbackPreserved: Boolean(result.fallbackPreserved),
        data: result.effectiveRate || null
      });
    }

    return res.json({
      success: true,
      message: result.skipped
        ? (result.skipReason || 'Exchange rate already up to date.')
        : 'USD/INR exchange rate refreshed successfully from ExchangeRate-API.',
      refreshed: Boolean(result.refreshed),
      skipped: Boolean(result.skipped),
      data: result.effectiveRate
    });
  } catch (error) {
    if (error instanceof CurrencyValidationError) {
      return res.status(error.statusCode || 400).json({
        success: false,
        code: error.code,
        message: error.message
      });
    }
    console.error('[CurrencyController] Error refreshing currency rate:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_REFRESH_ERROR',
      message: error.message || 'Failed to refresh USD/INR exchange rate.'
    });
  }
};

exports.setCurrencyOverride = async (req, res) => {
  try {
    const { rate, reason, expiresAt } = req.body || {};
    const effective = await currencyRateService.setManualOverride({
      rate,
      reason,
      expiresAt,
      actorUser: req.user || null
    });

    return res.json({
      success: true,
      message: 'Manual USD/INR exchange rate override saved and activated.',
      data: {
        available: true,
        ...effective
      }
    });
  } catch (error) {
    if (error instanceof CurrencyValidationError) {
      return res.status(error.statusCode || 400).json({
        success: false,
        code: error.code,
        message: error.message
      });
    }
    console.error('[CurrencyController] Error setting currency override:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_OVERRIDE_ERROR',
      message: error.message || 'Failed to configure manual exchange rate override.'
    });
  }
};

exports.clearCurrencyOverride = async (req, res) => {
  try {
    const reason = (req.body && req.body.reason) || (req.query && req.query.reason) || 'Manual override cleared by administrator';
    const status = await currencyRateService.clearManualOverride({
      actorUser: req.user || null,
      reason
    });

    return res.json({
      success: true,
      message: status.cleared
        ? 'Manual override cleared; reverted to stored ExchangeRate-API provider rate.'
        : 'No active manual override was present.',
      data: status
    });
  } catch (error) {
    console.error('[CurrencyController] Error clearing currency override:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_OVERRIDE_CLEAR_ERROR',
      message: error.message || 'Failed to clear manual exchange rate override.'
    });
  }
};

exports.getCurrencyHistory = async (req, res) => {
  try {
    const { page = 1, limit = 20, sourceType = 'all' } = req.query || {};
    const result = await currencyRateService.getHistory({ page, limit, sourceType });
    return res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('[CurrencyController] Error fetching currency rate history:', error);
    return res.status(500).json({
      success: false,
      code: 'CURRENCY_HISTORY_ERROR',
      message: 'Failed to retrieve currency exchange rate audit history.'
    });
  }
};
