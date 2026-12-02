'use strict';

/**
 * Central Currency Rate Service
 * Single source of truth for USD/INR effective rate resolution, provider refreshes,
 * time-bounded administrative overrides, caching, audit logging, and report snapshots.
 */

const { AuditLog } = require('../models');
const { ExchangeRateProvider, ExchangeRateProviderError } = require('./exchangeRateProvider');
const { CurrencyRateRepository } = require('./currencyRateRepository');
const {
  convertUSDToINR,
  convertINRToUSD,
  convertINRLakhsToUSD,
  formatCurrency
} = require('../utils/currencyConversion');

class CurrencyUnavailableError extends Error {
  constructor(message = 'No valid USD/INR exchange rate is available. Configure EXCHANGERATE_API_KEY and refresh or set an admin override.', details = {}) {
    super(message);
    this.name = 'CurrencyUnavailableError';
    this.code = 'CURRENCY_RATE_UNAVAILABLE';
    this.statusCode = 503;
    this.details = details;
  }
}

class CurrencyValidationError extends Error {
  constructor(message, code = 'CURRENCY_VALIDATION_ERROR', statusCode = 400) {
    super(message);
    this.name = 'CurrencyValidationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

class CurrencyRateService {
  constructor(deps = {}) {
    this.provider = deps.provider || new ExchangeRateProvider();
    this.repository = deps.repository || new CurrencyRateRepository();
    this.AuditLog = deps.AuditLog !== undefined ? deps.AuditLog : AuditLog;
    this.cacheTtlMs = Number.isFinite(deps.cacheTtlMs)
      ? deps.cacheTtlMs
      : (parseInt(process.env.CURRENCY_RATE_CACHE_TTL_MS, 10) || 5 * 60 * 1000);
    this.staleGraceMs = Number.isFinite(deps.staleGraceMs)
      ? deps.staleGraceMs
      : ((parseInt(process.env.CURRENCY_RATE_STALE_GRACE_MINUTES, 10) || 90) * 60 * 1000);
    this.minRefreshCooldownMs = Number.isFinite(deps.minRefreshCooldownMs)
      ? deps.minRefreshCooldownMs
      : ((parseInt(process.env.CURRENCY_RATE_MIN_REFRESH_COOLDOWN_MINUTES, 10) || 5) * 60 * 1000);

    this._cache = null;
    this._inFlightRefresh = null;
  }

  invalidateCache() {
    this._cache = null;
  }

  _buildEffectiveDto(overrideRow, stateRow) {
    const now = Date.now();
    const stateRate = stateRow && Number(stateRow.exchangeRate) > 0
      ? Number(Number(stateRow.exchangeRate).toFixed(6))
      : null;

    const providerNextUpdateAt = stateRow?.providerNextUpdateAt
      ? new Date(stateRow.providerNextUpdateAt)
      : null;
    const isProviderStale = Boolean(
      providerNextUpdateAt && now > (providerNextUpdateAt.getTime() + this.staleGraceMs)
    );

    const providerStatus = !stateRow
      ? 'unavailable'
      : stateRow.refreshStatus === 'error' || stateRow.refreshStatus === 'stale_error'
        ? (isProviderStale ? 'stale_error' : 'error')
        : (isProviderStale ? 'stale' : 'ok');

    if (overrideRow) {
      const overrideRate = Number(Number(overrideRow.overrideRate).toFixed(6));
      return {
        baseCurrency: overrideRow.baseCurrency || 'USD',
        targetCurrency: overrideRow.targetCurrency || 'INR',
        exchangeRate: overrideRate,
        rate: overrideRate,
        effectiveSource: 'manual_override',
        source: 'manual_override',
        provider: stateRow?.provider || 'exchangerate-api',
        providerRate: stateRate,
        providerUpdatedAt: stateRow?.providerUpdatedAt ? new Date(stateRow.providerUpdatedAt).toISOString() : null,
        fetchedAt: stateRow?.fetchedAt ? new Date(stateRow.fetchedAt).toISOString() : null,
        nextUpdateAt: providerNextUpdateAt ? providerNextUpdateAt.toISOString() : null,
        effectiveDate: new Date(overrideRow.updated_at || overrideRow.created_at || Date.now()).toISOString().split('T')[0],
        status: 'override_active',
        providerStatus,
        stale: false,
        isOverrideActive: true,
        isManualOverride: true,
        overrideId: overrideRow.id,
        overrideReason: overrideRow.reason,
        overrideExpiresAt: new Date(overrideRow.expiresAt).toISOString(),
        lastError: stateRow?.lastError || null,
        lastAttemptAt: stateRow?.lastAttemptAt ? new Date(stateRow.lastAttemptAt).toISOString() : null
      };
    }

    if (!stateRow || !stateRate) {
      return null;
    }

    return {
      baseCurrency: stateRow.baseCurrency || 'USD',
      targetCurrency: stateRow.targetCurrency || 'INR',
      exchangeRate: stateRate,
      rate: stateRate,
      effectiveSource: 'provider',
      source: stateRow.provider || 'exchangerate-api',
      provider: stateRow.provider || 'exchangerate-api',
      providerRate: stateRate,
      providerUpdatedAt: stateRow.providerUpdatedAt ? new Date(stateRow.providerUpdatedAt).toISOString() : null,
      fetchedAt: stateRow.fetchedAt ? new Date(stateRow.fetchedAt).toISOString() : null,
      nextUpdateAt: providerNextUpdateAt ? providerNextUpdateAt.toISOString() : null,
      effectiveDate: (stateRow.providerUpdatedAt || stateRow.fetchedAt || new Date()).toISOString().split('T')[0],
      status: providerStatus,
      providerStatus,
      stale: isProviderStale,
      isOverrideActive: false,
      isManualOverride: false,
      overrideId: null,
      overrideReason: null,
      overrideExpiresAt: null,
      lastError: stateRow.lastError || null,
      lastAttemptAt: stateRow.lastAttemptAt ? new Date(stateRow.lastAttemptAt).toISOString() : null
    };
  }

  /**
   * Returns current effective USD/INR exchange rate following strict precedence:
   * 1. Active unexpired manual override
   * 2. Latest valid ExchangeRate-API cached rate in currency_rate_state
   * 3. Throws structured CurrencyUnavailableError (no guessed fallback rate)
   */
  async getEffectiveExchangeRate({ forceDb = false } = {}) {
    if (!forceDb && this._cache && Date.now() < this._cache.expiresAt) {
      const cached = this._cache.value;
      if (cached && (!cached.isOverrideActive || new Date(cached.overrideExpiresAt).getTime() > Date.now())) {
        // Recompute live staleness flag without waiting for cache expiration
        const isNowStale = Boolean(
          !cached.isOverrideActive &&
          cached.nextUpdateAt &&
          Date.now() > new Date(cached.nextUpdateAt).getTime() + this.staleGraceMs
        );
        return {
          ...cached,
          stale: isNowStale,
          status: cached.isOverrideActive
            ? 'override_active'
            : (isNowStale ? (cached.lastError ? 'stale_error' : 'stale') : cached.status)
        };
      }
      this._cache = null;
    }

    const [activeOverride, stateRow] = await Promise.all([
      this.repository.getActiveOverride('USD', 'INR'),
      this.repository.getProviderState('USD', 'INR')
    ]);

    const effective = this._buildEffectiveDto(activeOverride, stateRow);
    if (!effective) {
      throw new CurrencyUnavailableError(
        'No valid USD/INR exchange rate is available in centralized storage.',
        {
          providerStatePresent: Boolean(stateRow),
          lastError: stateRow?.lastError || null,
          lastAttemptAt: stateRow?.lastAttemptAt || null
        }
      );
    }

    this._cache = {
      value: effective,
      expiresAt: Date.now() + this.cacheTtlMs
    };

    return effective;
  }

  /**
   * Non-throwing status payload designed for Admin UI diagnostics even before initial fetch.
   */
  async getRateStatus() {
    try {
      const effective = await this.getEffectiveExchangeRate({ forceDb: true });
      return {
        available: true,
        ...effective
      };
    } catch (err) {
      if (err instanceof CurrencyUnavailableError) {
        const stateRow = await this.repository.getProviderState('USD', 'INR').catch(() => null);
        return {
          available: false,
          baseCurrency: 'USD',
          targetCurrency: 'INR',
          exchangeRate: null,
          rate: null,
          effectiveSource: 'unavailable',
          source: 'unavailable',
          provider: 'exchangerate-api',
          providerRate: null,
          providerUpdatedAt: null,
          fetchedAt: null,
          nextUpdateAt: null,
          status: 'unavailable',
          providerStatus: 'unavailable',
          stale: true,
          isOverrideActive: false,
          isManualOverride: false,
          overrideReason: null,
          overrideExpiresAt: null,
          lastError: stateRow?.lastError || err.message,
          lastAttemptAt: stateRow?.lastAttemptAt ? new Date(stateRow.lastAttemptAt).toISOString() : null,
          apiKeyConfigured: Boolean(String(process.env.EXCHANGERATE_API_KEY || '').trim())
        };
      }
      throw err;
    }
  }

  async _writeAuditLog(action, actorUser, { description, previousValue, newValue, reason, affectedRecordId = 'USD-INR', result = 'Success' }) {
    if (!this.AuditLog) return;
    try {
      await this.AuditLog.create({
        userId: actorUser?.id || null,
        adminUserId: actorUser?.id || null,
        adminIdentity: actorUser?.email || actorUser?.name || 'system',
        userName: actorUser?.name || 'System',
        userRole: actorUser?.role || 'system',
        action,
        module: 'currency_management',
        entity: 'CurrencyRate',
        entityType: 'CurrencyRate',
        affectedRecordId,
        reason: reason || description,
        description,
        previousValue: previousValue ? JSON.stringify(previousValue) : null,
        newValue: newValue ? JSON.stringify(newValue) : null,
        result
      });
    } catch (auditErr) {
      console.warn('[CurrencyRateService] Audit log write warning:', auditErr.message);
    }
  }

  /**
   * Refreshes the central USD/INR rate from ExchangeRate-API using concurrency locking
   * and safe failure fallback (preserves last valid rate on provider error).
   */
  async refreshRate({ force = false, triggeredBy = 'manual', actorUser = null } = {}) {
    if (this._inFlightRefresh) {
      return this._inFlightRefresh;
    }

    const execute = async () => {
      const lockOutcome = await this.repository.withRefreshLock('USD', 'INR', async (transaction) => {
        const currentState = await this.repository.getProviderState('USD', 'INR', { transaction });
        const now = Date.now();

        if (!force && currentState?.providerNextUpdateAt) {
          const nextDueMs = new Date(currentState.providerNextUpdateAt).getTime();
          if (now < nextDueMs) {
            const effective = await this.getEffectiveExchangeRate({ forceDb: true });
            return {
              refreshed: false,
              skipped: true,
              skipReason: `Provider next update window not reached yet (next update: ${new Date(nextDueMs).toISOString()})`,
              effectiveRate: effective
            };
          }
        }

        if (force && currentState?.lastAttemptAt && triggeredBy === 'manual') {
          const elapsedSinceAttempt = now - new Date(currentState.lastAttemptAt).getTime();
          if (elapsedSinceAttempt < this.minRefreshCooldownMs) {
            const waitSec = Math.ceil((this.minRefreshCooldownMs - elapsedSinceAttempt) / 1000);
            throw new CurrencyValidationError(
              `Manual provider refresh is rate-limited to protect quota. Please wait ${waitSec}s before retrying.`,
              'REFRESH_COOLDOWN_ACTIVE',
              429
            );
          }
        }

        try {
          const providerPayload = await this.provider.fetchLatestUsdToInrRate();
          const savedState = await this.repository.upsertProviderSuccess(providerPayload, {
            actorUserId: actorUser?.id || null,
            reason: `ExchangeRate-API refresh (${triggeredBy})`,
            triggeredBy,
            transaction
          });

          this.invalidateCache();
          const activeOverride = await this.repository.getActiveOverride('USD', 'INR', { transaction });
          const effective = this._buildEffectiveDto(activeOverride, savedState);

          await this._writeAuditLog('CURRENCY_RATE_REFRESHED', actorUser, {
            description: `Refreshed USD/INR provider rate via ${triggeredBy}: ${providerPayload.exchangeRate}`,
            previousValue: currentState ? { exchangeRate: Number(currentState.exchangeRate), providerUpdatedAt: currentState.providerUpdatedAt } : null,
            newValue: { exchangeRate: Number(providerPayload.exchangeRate), providerUpdatedAt: providerPayload.providerUpdatedAt },
            reason: triggeredBy
          });

          return {
            refreshed: true,
            skipped: false,
            effectiveRate: effective,
            providerRate: Number(providerPayload.exchangeRate),
            providerUpdatedAt: providerPayload.providerUpdatedAt.toISOString(),
            providerNextUpdateAt: providerPayload.providerNextUpdateAt.toISOString()
          };
        } catch (providerErr) {
          const errorMsg = providerErr instanceof ExchangeRateProviderError
            ? `${providerErr.code}: ${providerErr.message}`
            : (providerErr?.message || 'Unknown provider failure');

          await this.repository.recordProviderFailure('USD', 'INR', errorMsg, transaction);
          this.invalidateCache();

          await this._writeAuditLog('CURRENCY_RATE_REFRESH_FAILED', actorUser, {
            description: `Failed USD/INR provider refresh (${triggeredBy}): ${errorMsg}`,
            previousValue: currentState ? { exchangeRate: Number(currentState.exchangeRate) } : null,
            newValue: { error: errorMsg },
            reason: triggeredBy,
            result: 'Failed'
          });

          // Fallback preservation: return last valid rate if present, alongside explicit error metadata
          const fallbackOverride = await this.repository.getActiveOverride('USD', 'INR', { transaction });
          const updatedState = await this.repository.getProviderState('USD', 'INR', { transaction });
          const preservedEffective = this._buildEffectiveDto(fallbackOverride, updatedState);

          return {
            refreshed: false,
            skipped: false,
            failed: true,
            error: {
              code: providerErr?.code || 'PROVIDER_REFRESH_FAILED',
              message: errorMsg,
              statusCode: providerErr?.statusCode || 502
            },
            fallbackPreserved: Boolean(preservedEffective),
            effectiveRate: preservedEffective
          };
        }
      });

      if (!lockOutcome.lockAcquired) {
        const effective = await this.getRateStatus();
        return {
          refreshed: false,
          skipped: true,
          skipReason: 'Another currency refresh job is already in progress.',
          effectiveRate: effective
        };
      }

      return lockOutcome.result;
    };

    this._inFlightRefresh = execute().finally(() => {
      this._inFlightRefresh = null;
    });

    return this._inFlightRefresh;
  }

  /**
   * Creates an explicit time-bounded administrative override for USD/INR.
   */
  async setManualOverride({ rate, reason, expiresAt, actorUser = null }) {
    const numericRate = Number(rate);
    if (!Number.isFinite(numericRate) || numericRate <= 0 || numericRate > 100000) {
      throw new CurrencyValidationError('Override rate must be a finite positive number (INR per 1 USD).');
    }

    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      throw new CurrencyValidationError('A justification reason is required when setting a manual exchange rate override.');
    }

    if (!expiresAt) {
      throw new CurrencyValidationError('An override expiration timestamp (expiresAt) is required.');
    }

    const expiryDate = new Date(expiresAt);
    if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
      throw new CurrencyValidationError('Override expiration timestamp must be a valid future UTC timestamp.');
    }

    const previousStatus = await this.getRateStatus().catch(() => null);
    const created = await this.repository.createOverride({
      baseCurrency: 'USD',
      targetCurrency: 'INR',
      overrideRate: Number(numericRate.toFixed(6)),
      reason: cleanReason,
      expiresAt: expiryDate,
      actorUserId: actorUser?.id || null
    });

    this.invalidateCache();
    const effective = await this.getEffectiveExchangeRate({ forceDb: true });

    await this._writeAuditLog('CURRENCY_OVERRIDE_SET', actorUser, {
      description: `Set manual USD/INR override to ${numericRate} expiring at ${expiryDate.toISOString()}`,
      previousValue: previousStatus?.exchangeRate ? { exchangeRate: previousStatus.exchangeRate, source: previousStatus.effectiveSource } : null,
      newValue: { exchangeRate: Number(created.overrideRate), expiresAt: created.expiresAt, reason: cleanReason },
      reason: cleanReason
    });

    return effective;
  }

  /**
   * Clears any active manual override and reverts to the latest stored provider rate.
   */
  async clearManualOverride({ actorUser = null, reason = 'Manual override cleared by administrator' } = {}) {
    const cleanReason = String(reason || '').trim() || 'Manual override cleared by administrator';
    const cleared = await this.repository.clearOverride({
      baseCurrency: 'USD',
      targetCurrency: 'INR',
      actorUserId: actorUser?.id || null,
      reason: cleanReason
    });

    this.invalidateCache();

    if (cleared) {
      await this._writeAuditLog('CURRENCY_OVERRIDE_CLEARED', actorUser, {
        description: `Cleared manual USD/INR override (${cleared.overrideRate})`,
        previousValue: { overrideRate: Number(cleared.overrideRate), reason: cleared.reason },
        newValue: { cleared: true },
        reason: cleanReason
      });
    }

    const status = await this.getRateStatus();
    return {
      cleared: Boolean(cleared),
      ...status
    };
  }

  async getHistory(options = {}) {
    return this.repository.getHistory({
      baseCurrency: 'USD',
      targetCurrency: 'INR',
      ...options
    });
  }

  /**
   * Captures a self-contained immutable currency snapshot for institutional report generation.
   * Report snapshots and exports embed this metadata so historical reports never mutate.
   */
  async getCurrencySnapshot() {
    const status = await this.getRateStatus();
    return {
      baseCurrency: 'USD',
      targetCurrency: 'INR',
      exchangeRate: status.exchangeRate,
      effectiveSource: status.effectiveSource,
      provider: status.provider,
      providerUpdatedAt: status.providerUpdatedAt,
      fetchedAt: status.fetchedAt,
      nextUpdateAt: status.nextUpdateAt,
      status: status.status,
      isOverrideActive: Boolean(status.isOverrideActive),
      overrideReason: status.overrideReason || null,
      overrideExpiresAt: status.overrideExpiresAt || null,
      capturedAt: new Date().toISOString(),
      available: Boolean(status.available)
    };
  }
}

const currencyRateService = new CurrencyRateService();

module.exports = {
  CurrencyRateService,
  CurrencyUnavailableError,
  CurrencyValidationError,
  currencyRateService,
  getEffectiveExchangeRate: (opts) => currencyRateService.getEffectiveExchangeRate(opts),
  getCurrencySnapshot: () => currencyRateService.getCurrencySnapshot(),
  convertUSDToINR,
  convertINRToUSD,
  convertINRLakhsToUSD,
  formatCurrency
};
