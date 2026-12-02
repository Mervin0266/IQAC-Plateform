'use strict';

/**
 * Render Cron Job Entrypoint: Daily USD/INR Exchange Rate Refresh
 * Run via: `npm run refresh-currency` (or `node scripts/refreshCurrencyRate.js`)
 * Schedule suggestion on Render Cron Job: `15 0 * * *` (daily at 00:15 UTC, right after ExchangeRate-API 00:00 UTC update)
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config();

const { sequelize } = require('../config/database');
const { runScheduledCurrencyRefresh } = require('../services/currencyRefreshScheduler');

async function main() {
  try {
    await sequelize.authenticate();
    const force = process.argv.includes('--force');
    const summary = await runScheduledCurrencyRefresh({ force });
    console.log('[CurrencyCron] Execution summary:', JSON.stringify(summary));
    // Exit 0 when succeeded, skipped, or safely preserved last valid rate; exit 1 only when no usable rate exists AND failed
    if (summary.failed && !summary.fallbackPreserved) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('[CurrencyCron] Fatal error:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close().catch(() => {});
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
