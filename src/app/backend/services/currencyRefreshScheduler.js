'use strict';

/**
 * Currency Refresh Scheduler Service
 * Runs scheduled daily USD/INR refreshes anchored to ExchangeRate-API's
 * time_next_update_at schedule, using DB advisory locking to prevent duplicates.
 *
 * Deployment model:
 * - Production primary trigger: Render Cron Job executing `npm run refresh-currency`
 *   (src/app/backend/scripts/refreshCurrencyRate.js) daily.
 * - Optional in-process fallback scheduler ONLY when ENABLE_IN_PROCESS_CURRENCY_SCHEDULER=true.
 */

const { currencyRateService } = require('./currencyRateService');

let scheduledTimer = null;
let lastRunSummary = null;

async function runScheduledCurrencyRefresh({ force = false, service = currencyRateService } = {}) {
  const startedAt = new Date().toISOString();
  try {
    const result = await service.refreshRate({
      force,
      triggeredBy: 'cron_scheduler',
      actorUser: null
    });

    lastRunSummary = {
      startedAt,
      finishedAt: new Date().toISOString(),
      refreshed: Boolean(result.refreshed),
      skipped: Boolean(result.skipped),
      failed: Boolean(result.failed),
      skipReason: result.skipReason || null,
      error: result.error || null,
      fallbackPreserved: Boolean(result.fallbackPreserved),
      exchangeRate: result.effectiveRate?.exchangeRate ?? null
    };

    if (result.failed) {
      console.warn(
        `[CurrencyRefreshScheduler] Refresh failed (${result.error?.message || 'unknown'}). Fallback preserved: ${result.fallbackPreserved}`
      );
    } else if (result.skipped) {
      console.log(`[CurrencyRefreshScheduler] Skipped: ${result.skipReason}`);
    } else {
      console.log(`[CurrencyRefreshScheduler] Updated USD/INR rate: ${result.providerRate}`);
    }

    return lastRunSummary;
  } catch (err) {
    lastRunSummary = {
      startedAt,
      finishedAt: new Date().toISOString(),
      refreshed: false,
      skipped: false,
      failed: true,
      error: { code: err?.code || 'SCHEDULER_ERROR', message: err?.message || 'Unexpected error' },
      fallbackPreserved: false
    };
    console.error('[CurrencyRefreshScheduler] Unexpected execution error:', err?.message || err);
    return lastRunSummary;
  }
}

function initCurrencyScheduler() {
  if (process.env.ENABLE_IN_PROCESS_CURRENCY_SCHEDULER !== 'true') {
    return null;
  }
  if (scheduledTimer) {
    return scheduledTimer;
  }

  // Run every 6 hours inside-process only if explicitly enabled; respects provider_next_update_at + DB lock
  const intervalMs = 6 * 60 * 60 * 1000;
  scheduledTimer = setInterval(() => {
    runScheduledCurrencyRefresh({ force: false }).catch(() => {});
  }, intervalMs);

  if (typeof scheduledTimer.unref === 'function') {
    scheduledTimer.unref();
  }

  return scheduledTimer;
}

function stopCurrencyScheduler() {
  if (scheduledTimer) {
    clearInterval(scheduledTimer);
    scheduledTimer = null;
  }
}

function getLastCurrencySchedulerRun() {
  return lastRunSummary;
}

module.exports = {
  runScheduledCurrencyRefresh,
  initCurrencyScheduler,
  stopCurrencyScheduler,
  getLastCurrencySchedulerRun
};
