'use strict';

/**
 * Legacy-Compatible Exchange Rate Service Adapter
 * Delegates all rate resolution, provider refreshes, and overrides to the central
 * currencyRateService so all callers (including /api/system/exchange-rate* and
 * public research analytics) share one single centralized source of truth.
 */

const { currencyRateService } = require('./currencyRateService');

class ExchangeRateService {
  /**
   * Returns current effective USD/INR exchange rate in legacy-compatible shape
   * enriched with full centralized metadata.
   */
  async getEffectiveRate() {
    return currencyRateService.getEffectiveExchangeRate();
  }

  /**
   * Delegates manual override creation. If a legacy caller omits expiresAt,
   * applies a bounded 24-hour expiration so overrides are always time-bounded.
   */
  async setManualOverride(rate, notes = '', user = null, expiresAt = null) {
    const reason = String(notes || '').trim() || 'Manual override via System Exchange Rate dialog';
    const effectiveExpiresAt = expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return currencyRateService.setManualOverride({
      rate,
      reason,
      expiresAt: effectiveExpiresAt,
      actorUser: user
    });
  }

  /**
   * Clears manual override and reverts to stored provider rate.
   */
  async resetManualOverride(user = null, reason = 'Manual override cleared') {
    return currencyRateService.clearManualOverride({
      actorUser: user,
      reason
    });
  }

  /**
   * Triggers provider refresh via ExchangeRateProvider.
   */
  async fetchLatestExternalRate(options = {}) {
    return currencyRateService.refreshRate(options);
  }
}

module.exports = new ExchangeRateService();
module.exports.ExchangeRateService = ExchangeRateService;
