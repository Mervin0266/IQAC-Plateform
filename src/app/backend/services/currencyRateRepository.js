'use strict';

/**
 * Currency Rate Repository
 * Encapsulates PostgreSQL persistence and PostgreSQL transaction advisory locking
 * for currency_rate_state, currency_rate_history, and currency_rate_overrides.
 */

const { sequelize } = require('../config/database');
const {
  CurrencyRateState,
  CurrencyRateHistory,
  CurrencyRateOverride,
  User
} = require('../models');

const REFRESH_LOCK_NAMESPACE = 'iqac_currency_refresh';

class CurrencyRateRepository {
  constructor(deps = {}) {
    this.sequelize = deps.sequelize || sequelize;
    this.CurrencyRateState = deps.CurrencyRateState || CurrencyRateState;
    this.CurrencyRateHistory = deps.CurrencyRateHistory || CurrencyRateHistory;
    this.CurrencyRateOverride = deps.CurrencyRateOverride || CurrencyRateOverride;
    this.User = deps.User || User;
  }

  /**
   * Runs `workFn` under a PostgreSQL transaction-scoped advisory lock when available.
   * Ensures concurrent manual triggers or scheduler ticks cannot race provider updates.
   */
  async withRefreshLock(baseCurrency, targetCurrency, workFn) {
    const lockKey = `${REFRESH_LOCK_NAMESPACE}:${baseCurrency}:${targetCurrency}`;
    if (!this.sequelize || typeof this.sequelize.transaction !== 'function') {
      const result = await workFn(null);
      return { lockAcquired: true, result };
    }

    return this.sequelize.transaction(async (transaction) => {
      const [rows] = await this.sequelize.query(
        'SELECT pg_try_advisory_xact_lock(hashtext(:lockKey)) AS acquired;',
        {
          replacements: { lockKey },
          transaction
        }
      );
      const acquired = Boolean(rows && rows[0] && rows[0].acquired);
      if (!acquired) {
        return { lockAcquired: false, result: null };
      }
      const result = await workFn(transaction);
      return { lockAcquired: true, result };
    });
  }

  async getProviderState(baseCurrency = 'USD', targetCurrency = 'INR', options = {}) {
    return this.CurrencyRateState.findOne({
      where: { baseCurrency, targetCurrency },
      transaction: options.transaction || undefined
    });
  }

  /**
   * Upserts the single current provider state row and appends a deduplicated history record.
   */
  async upsertProviderSuccess(providerPayload, { actorUserId = null, reason = null, triggeredBy = 'scheduler', transaction = null } = {}) {
    const {
      baseCurrency = 'USD',
      targetCurrency = 'INR',
      exchangeRate,
      provider,
      providerUpdatedAt,
      providerNextUpdateAt,
      fetchedAt = new Date(),
      rawPayloadMetadata = {}
    } = providerPayload;

    const existing = await this.CurrencyRateState.findOne({
      where: { baseCurrency, targetCurrency },
      transaction: transaction || undefined
    });

    let stateRecord;
    if (existing) {
      stateRecord = await existing.update({
        exchangeRate,
        provider,
        providerUpdatedAt,
        providerNextUpdateAt,
        fetchedAt,
        refreshStatus: 'ok',
        lastError: null,
        lastAttemptAt: fetchedAt,
        rawPayloadMetadata
      }, { transaction: transaction || undefined });
    } else {
      stateRecord = await this.CurrencyRateState.create({
        baseCurrency,
        targetCurrency,
        exchangeRate,
        provider,
        providerUpdatedAt,
        providerNextUpdateAt,
        fetchedAt,
        refreshStatus: 'ok',
        lastError: null,
        lastAttemptAt: fetchedAt,
        rawPayloadMetadata
      }, { transaction: transaction || undefined });
    }

    // Deduplicate identical consecutive provider snapshots in history
    const latestHistory = await this.CurrencyRateHistory.findOne({
      where: { baseCurrency, targetCurrency },
      order: [['created_at', 'DESC']],
      transaction: transaction || undefined
    });

    const isSameProviderSnapshot = latestHistory &&
      latestHistory.sourceType === 'provider' &&
      Number(latestHistory.exchangeRate) === Number(exchangeRate) &&
      latestHistory.providerUpdatedAt &&
      providerUpdatedAt &&
      new Date(latestHistory.providerUpdatedAt).getTime() === new Date(providerUpdatedAt).getTime();

    if (!isSameProviderSnapshot) {
      await this.CurrencyRateHistory.create({
        baseCurrency,
        targetCurrency,
        exchangeRate,
        provider,
        sourceType: 'provider',
        providerUpdatedAt,
        providerNextUpdateAt,
        fetchedAt,
        actorUserId,
        reason: reason || `Provider refresh (${triggeredBy})`,
        metadata: {
          triggeredBy,
          rawPayloadMetadata
        }
      }, { transaction: transaction || undefined });
    }

    return stateRecord;
  }

  /**
   * Preserves last valid exchange_rate in currency_rate_state while updating failure diagnostics.
   */
  async recordProviderFailure(baseCurrency = 'USD', targetCurrency = 'INR', errorMessage = 'Provider refresh failed', transaction = null) {
    const existing = await this.CurrencyRateState.findOne({
      where: { baseCurrency, targetCurrency },
      transaction: transaction || undefined
    });

    if (!existing) {
      return null;
    }

    const now = new Date();
    const isStale = existing.providerNextUpdateAt
      ? now.getTime() > new Date(existing.providerNextUpdateAt).getTime()
      : false;

    return existing.update({
      refreshStatus: isStale ? 'stale_error' : 'error',
      lastError: String(errorMessage).slice(0, 1000),
      lastAttemptAt: now
    }, { transaction: transaction || undefined });
  }

  /**
   * Retrieves the active override, automatically retiring it if its expiry timestamp has passed.
   */
  async getActiveOverride(baseCurrency = 'USD', targetCurrency = 'INR', options = {}) {
    const active = await this.CurrencyRateOverride.findOne({
      where: {
        baseCurrency,
        targetCurrency,
        isActive: true
      },
      order: [['created_at', 'DESC']],
      transaction: options.transaction || undefined
    });

    if (!active) return null;

    const now = new Date();
    if (new Date(active.expiresAt).getTime() <= now.getTime()) {
      await active.update({
        isActive: false,
        deactivatedAt: now,
        deactivationReason: 'Expired automatically after reaching expires_at threshold'
      }, { transaction: options.transaction || undefined });

      await this.CurrencyRateHistory.create({
        baseCurrency,
        targetCurrency,
        exchangeRate: Number(active.overrideRate),
        provider: 'manual_override',
        sourceType: 'override_expired',
        fetchedAt: now,
        actorUserId: active.createdBy || null,
        reason: `Override expired (${active.reason})`,
        metadata: {
          overrideId: active.id,
          expiredAt: active.expiresAt
        }
      }, { transaction: options.transaction || undefined });

      return null;
    }

    return active;
  }

  /**
   * Atomically replaces any existing active override with a new time-bounded override.
   */
  async createOverride({
    baseCurrency = 'USD',
    targetCurrency = 'INR',
    overrideRate,
    reason,
    expiresAt,
    actorUserId = null
  }) {
    const run = async (transaction) => {
      const now = new Date();
      const existingActive = await this.CurrencyRateOverride.findOne({
        where: { baseCurrency, targetCurrency, isActive: true },
        transaction: transaction || undefined
      });

      if (existingActive) {
        await existingActive.update({
          isActive: false,
          deactivatedBy: actorUserId,
          deactivatedAt: now,
          deactivationReason: 'Superseded by new manual override'
        }, { transaction: transaction || undefined });
      }

      const created = await this.CurrencyRateOverride.create({
        baseCurrency,
        targetCurrency,
        overrideRate,
        reason,
        expiresAt,
        isActive: true,
        createdBy: actorUserId
      }, { transaction: transaction || undefined });

      await this.CurrencyRateHistory.create({
        baseCurrency,
        targetCurrency,
        exchangeRate: overrideRate,
        provider: 'manual_override',
        sourceType: 'manual_override',
        fetchedAt: now,
        actorUserId,
        reason,
        metadata: {
          overrideId: created.id,
          expiresAt: created.expiresAt
        }
      }, { transaction: transaction || undefined });

      return created;
    };

    if (this.sequelize && typeof this.sequelize.transaction === 'function') {
      return this.sequelize.transaction(run);
    }
    return run(null);
  }

  /**
   * Deactivates any active manual override and records the reversion event.
   */
  async clearOverride({
    baseCurrency = 'USD',
    targetCurrency = 'INR',
    actorUserId = null,
    reason = 'Manual override cleared by administrator'
  }) {
    const run = async (transaction) => {
      const active = await this.CurrencyRateOverride.findOne({
        where: { baseCurrency, targetCurrency, isActive: true },
        transaction: transaction || undefined
      });

      if (!active) return null;

      const now = new Date();
      await active.update({
        isActive: false,
        deactivatedBy: actorUserId,
        deactivatedAt: now,
        deactivationReason: reason
      }, { transaction: transaction || undefined });

      await this.CurrencyRateHistory.create({
        baseCurrency,
        targetCurrency,
        exchangeRate: Number(active.overrideRate),
        provider: 'manual_override',
        sourceType: 'override_cleared',
        fetchedAt: now,
        actorUserId,
        reason,
        metadata: {
          overrideId: active.id
        }
      }, { transaction: transaction || undefined });

      return active;
    };

    if (this.sequelize && typeof this.sequelize.transaction === 'function') {
      return this.sequelize.transaction(run);
    }
    return run(null);
  }

  async getHistory({
    baseCurrency = 'USD',
    targetCurrency = 'INR',
    page = 1,
    limit = 20,
    sourceType = null
  } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const where = { baseCurrency, targetCurrency };
    if (sourceType && sourceType !== 'all') {
      where.sourceType = sourceType;
    }

    const include = this.User
      ? [{ model: this.User, as: 'actor', attributes: ['id', 'name', 'email'], required: false }]
      : [];

    const { rows, count } = await this.CurrencyRateHistory.findAndCountAll({
      where,
      include,
      order: [['created_at', 'DESC']],
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit
    });

    return {
      rows,
      total: count,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(count / safeLimit))
    };
  }
}

module.exports = {
  CurrencyRateRepository
};
