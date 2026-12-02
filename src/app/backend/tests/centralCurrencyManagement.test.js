'use strict';

process.env.NODE_ENV = 'development';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../server');
const { sequelize } = require('../config/database');
const {
  User,
  AuditLog,
  ReportSnapshot,
  ReportHistory,
  CurrencyRateState,
  CurrencyRateHistory,
  CurrencyRateOverride
} = require('../models');
const { ExchangeRateProvider, ExchangeRateProviderError } = require('../services/exchangeRateProvider');
const { CurrencyRateService, CurrencyUnavailableError } = require('../services/currencyRateService');
const { currencyRateService } = require('../services/currencyRateService');
const { runScheduledCurrencyRefresh } = require('../services/currencyRefreshScheduler');
const {
  convertUSDToINR,
  convertINRToUSD,
  convertINRLakhsToUSD,
  formatCurrency
} = require('../utils/currencyConversion');
const {
  calculateReportAnalytics,
  generateReportBuilderExport
} = require('../services/institutionalReportBuilderService');

function makeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );
}

async function testProviderValidationAndRetries() {
  console.log('1. Testing ExchangeRateProvider validation, header auth, and bounded retries...');
  let capturedHeaders = null;
  let capturedUrl = null;
  let callCount = 0;

  const validProvider = new ExchangeRateProvider({
    getApiKey: () => 'secret-test-key-should-never-leak',
    fetchImpl: async (url, init) => {
      callCount += 1;
      capturedUrl = url;
      capturedHeaders = init.headers;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          result: 'success',
          base_code: 'USD',
          time_last_update_unix: 1733097600,
          time_last_update_utc: 'Mon, 02 Dec 2024 00:00:00 +0000',
          time_next_update_unix: 1733184000,
          time_next_update_utc: 'Tue, 03 Dec 2024 00:00:00 +0000',
          conversion_rates: { USD: 1, INR: 86.425 }
        })
      };
    }
  });

  const parsed = await validProvider.fetchLatestUsdToInrRate();
  assert.strictEqual(callCount, 1);
  assert.strictEqual(capturedUrl, 'https://v6.exchangerate-api.com/v6/latest/USD');
  assert.strictEqual(capturedHeaders.Authorization, 'Bearer secret-test-key-should-never-leak');
  assert.strictEqual(parsed.exchangeRate, 86.425);
  assert.strictEqual(parsed.provider, 'exchangerate-api');
  assert.ok(!JSON.stringify(parsed).includes('secret-test-key'), 'API key must never appear in parsed payload');

  // Permanent error (invalid-key) must NOT retry
  let permCalls = 0;
  const permErrorProvider = new ExchangeRateProvider({
    getApiKey: () => 'bad-key-123',
    maxRetries: 2,
    baseRetryDelayMs: 10,
    fetchImpl: async () => {
      permCalls += 1;
      return {
        ok: false,
        status: 403,
        text: async () => JSON.stringify({ result: 'error', 'error-type': 'invalid-key' })
      };
    }
  });
  await assert.rejects(
    () => permErrorProvider.fetchLatestUsdToInrRate(),
    (err) => err instanceof ExchangeRateProviderError && !err.transient && !err.message.includes('bad-key-123')
  );
  assert.strictEqual(permCalls, 1, 'Permanent invalid-key must not retry');

  // Transient 503 followed by 200 succeeds cleanly within retry budget
  let transCalls = 0;
  const retryProvider = new ExchangeRateProvider({
    getApiKey: () => 'valid-key',
    maxRetries: 2,
    baseRetryDelayMs: 10,
    fetchImpl: async () => {
      transCalls += 1;
      if (transCalls === 1) {
        return { ok: false, status: 503, text: async () => JSON.stringify({ result: 'error' }) };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          result: 'success',
          base_code: 'USD',
          time_last_update_unix: 1733097600,
          time_next_update_unix: 1733184000,
          conversion_rates: { INR: 86.75 }
        })
      };
    }
  });
  const retried = await retryProvider.fetchLatestUsdToInrRate();
  assert.strictEqual(transCalls, 2);
  assert.strictEqual(retried.exchangeRate, 86.75);

  // Malformed payload rejection (wrong base_code & zero/negative INR rate)
  assert.throws(
    () => validProvider.validateResponsePayload({
      result: 'success',
      base_code: 'EUR',
      time_last_update_unix: 1733097600,
      time_next_update_unix: 1733184000,
      conversion_rates: { INR: 86.4 }
    }),
    (err) => err instanceof ExchangeRateProviderError && err.code === 'INVALID_BASE_CURRENCY'
  );
  assert.throws(
    () => validProvider.validateResponsePayload({
      result: 'success',
      base_code: 'USD',
      time_last_update_unix: 1733097600,
      time_next_update_unix: 1733184000,
      conversion_rates: { INR: -5 }
    }),
    (err) => err instanceof ExchangeRateProviderError && err.code === 'INVALID_EXCHANGE_RATE'
  );
  console.log('   ✓ ExchangeRateProvider passed');
}

function testDecimalConversions() {
  console.log('2. Testing decimal-safe BigInt USD <-> INR conversions...');
  const usdToInr = convertUSDToINR('100.00', 86.425, 2);
  assert.strictEqual(usdToInr.amountInr, 8642.5);

  // Classic binary float edge case 0.1 + 0.2 equivalent precision
  const edgeMul = convertUSDToINR('10.10', 86.555, 2);
  assert.strictEqual(edgeMul.amountInr, 874.21); // 10.10 * 86.555 = 874.2055 -> rounds half-up to 874.21

  const inrToUsd = convertINRToUSD(8642.5, 86.425, 2);
  assert.strictEqual(inrToUsd.amountUsd, 100);

  const lakhsToUsd = convertINRLakhsToUSD(287.26, 86.5, 2);
  assert.strictEqual(lakhsToUsd.amountUsd, 332092.49); // 28726000 / 86.5 = 332092.4855... -> 332092.49

  assert.throws(() => convertINRToUSD(1000, 0), /positive/);
  assert.throws(() => convertUSDToINR(1000, -85), /positive/);
  assert.strictEqual(formatCurrency(123456.78, 'INR'), '₹1,23,456.78');
  assert.strictEqual(formatCurrency(332092.49, 'USD', { compact: true }), '$ 332.1K');
  console.log('   ✓ Decimal-safe conversion utilities passed');
}

async function runDatabaseAndIntegrationTests() {
  await sequelize.authenticate();

  const createdReportSnapshotIds = [];
  let adminUser = await User.findOne({ where: { role: 'admin', isActive: true } });
  let facultyUser = await User.findOne({ where: { role: 'faculty', isActive: true } });
  let createdAdmin = false;
  let createdFaculty = false;

  if (!adminUser) {
    adminUser = await User.create({
      name: 'Test Currency Admin',
      email: `currency_admin_${Date.now()}@christuniversity.in`,
      password: 'TempPassword#123',
      role: 'admin',
      isActive: true
    });
    createdAdmin = true;
  }
  if (!facultyUser) {
    facultyUser = await User.create({
      name: 'Test Currency Faculty',
      email: `currency_faculty_${Date.now()}@christuniversity.in`,
      password: 'TempPassword#123',
      role: 'faculty',
      isActive: true
    });
    createdFaculty = true;
  }

  const adminToken = makeToken(adminUser);
  const facultyToken = makeToken(facultyUser);

  // Snapshot pre-existing rows to restore cleanly on exit
  const prevStates = await CurrencyRateState.findAll({ raw: true });
  const prevOverrides = await CurrencyRateOverride.findAll({ raw: true });
  const testStartTime = new Date();

  try {
    // Isolate test currency tables temporarily
    await CurrencyRateOverride.destroy({ where: {} });
    await CurrencyRateState.destroy({ where: {} });
    currencyRateService.invalidateCache();

    console.log('3. Testing uninitialized state (strict unavailable, no guessed fallback rate)...');
    await assert.rejects(
      () => currencyRateService.getEffectiveExchangeRate({ forceDb: true }),
      (err) => err instanceof CurrencyUnavailableError && err.statusCode === 503
    );

    const unauthRes = await request(app).get('/api/currency/rate');
    assert.strictEqual(unauthRes.status, 401);

    const unavailApiRes = await request(app)
      .get('/api/currency/rate')
      .set('Authorization', `Bearer ${facultyToken}`);
    assert.strictEqual(unavailApiRes.status, 503);
    assert.strictEqual(unavailApiRes.body.code, 'CURRENCY_RATE_UNAVAILABLE');
    assert.strictEqual(unavailApiRes.body.data.exchangeRate, null);

    const adminUnavailRes = await request(app)
      .get('/api/admin/currency/rate')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(adminUnavailRes.status, 200);
    assert.strictEqual(adminUnavailRes.body.data.available, false);
    assert.strictEqual(adminUnavailRes.body.data.exchangeRate, null);

    // RBAC non-admin checks
    const forbiddenRefresh = await request(app)
      .post('/api/admin/currency/refresh')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({});
    assert.strictEqual(forbiddenRefresh.status, 403);

    const forbiddenOverride = await request(app)
      .post('/api/admin/currency/override')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ rate: 85, reason: 'Unauthorized', expiresAt: new Date(Date.now() + 3600000).toISOString() });
    assert.strictEqual(forbiddenOverride.status, 403);
    console.log('   ✓ Unavailable state & RBAC enforcement passed');

    console.log('4. Testing central provider storage, scheduler gating, and error preservation...');
    let providerFetchCount = 0;
    const futureNextUpdate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const mockedProvider = new ExchangeRateProvider({
      getApiKey: () => 'unit-test-key',
      fetchImpl: async () => {
        providerFetchCount += 1;
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            result: 'success',
            base_code: 'USD',
            time_last_update_unix: Math.floor(Date.now() / 1000),
            time_next_update_unix: Math.floor(futureNextUpdate.getTime() / 1000),
            conversion_rates: { INR: 86.25 }
          })
        };
      }
    });

    const isolatedService = new CurrencyRateService({
      provider: mockedProvider,
      minRefreshCooldownMs: 60 * 1000
    });

    const sched1 = await runScheduledCurrencyRefresh({ force: false, service: isolatedService });
    assert.strictEqual(sched1.refreshed, true);
    assert.strictEqual(sched1.exchangeRate, 86.25);
    assert.strictEqual(providerFetchCount, 1);

    // Second scheduled run before provider_next_update_at skips cleanly without hitting provider
    const sched2 = await runScheduledCurrencyRefresh({ force: false, service: isolatedService });
    assert.strictEqual(sched2.skipped, true);
    assert.strictEqual(providerFetchCount, 1, 'Scheduler must not duplicate API calls before next update window');

    // Manual cooldown triggers 429 error on immediate retry
    await assert.rejects(
      () => isolatedService.refreshRate({ force: true, triggeredBy: 'manual', actorUser: adminUser }),
      (err) => err.statusCode === 429 && err.code === 'REFRESH_COOLDOWN_ACTIVE'
    );

    // Provider failure preserves existing 86.25 rate and records failure diagnostics
    const failingService = new CurrencyRateService({
      provider: new ExchangeRateProvider({
        getApiKey: () => 'unit-test-key',
        maxRetries: 0,
        fetchImpl: async () => ({
          ok: false,
          status: 500,
          text: async () => JSON.stringify({ result: 'error' })
        })
      }),
      minRefreshCooldownMs: 0
    });
    // Simulate stale nextUpdate in DB
    await CurrencyRateState.update(
      { providerNextUpdateAt: new Date(Date.now() - 4 * 60 * 60 * 1000) },
      { where: { baseCurrency: 'USD', targetCurrency: 'INR' } }
    );
    const failOutcome = await failingService.refreshRate({ force: true, triggeredBy: 'cron_scheduler' });
    assert.strictEqual(failOutcome.failed, true);
    assert.strictEqual(failOutcome.fallbackPreserved, true);
    assert.strictEqual(failOutcome.effectiveRate.exchangeRate, 86.25);
    assert.strictEqual(failOutcome.effectiveRate.status, 'stale_error');
    console.log('   ✓ Provider persistence, scheduler windowing, cooldown, and safe fallback passed');

    console.log('5. Testing time-bounded manual override, expiry reversion, and API endpoints...');
    currencyRateService.invalidateCache();
    const rateResOk = await request(app)
      .get('/api/currency/rate')
      .set('Authorization', `Bearer ${facultyToken}`);
    assert.strictEqual(rateResOk.status, 200);
    assert.strictEqual(rateResOk.body.data.exchangeRate, 86.25);

    const legacyRes = await request(app)
      .get('/api/system/exchange-rate')
      .set('Authorization', `Bearer ${facultyToken}`);
    assert.strictEqual(legacyRes.status, 200);
    assert.strictEqual(legacyRes.body.data.rate, 86.25);

    // Invalid override (past expiration or empty reason) must be rejected with 400
    const badOverrideRes = await request(app)
      .post('/api/admin/currency/override')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rate: 89.5, reason: '', expiresAt: new Date(Date.now() + 3600000).toISOString() });
    assert.strictEqual(badOverrideRes.status, 400);

    // Valid override 88.80
    const overrideRes = await request(app)
      .post('/api/admin/currency/override')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rate: 88.80,
        reason: 'Audit quarter fixed USD rate',
        expiresAt: new Date(Date.now() + 3600000).toISOString()
      });
    assert.strictEqual(overrideRes.status, 200);
    assert.strictEqual(overrideRes.body.data.exchangeRate, 88.8);
    assert.strictEqual(overrideRes.body.data.isOverrideActive, true);

    const activeOverrideLookup = await request(app)
      .get('/api/currency/rate')
      .set('Authorization', `Bearer ${facultyToken}`);
    assert.strictEqual(activeOverrideLookup.body.data.exchangeRate, 88.8);
    assert.strictEqual(activeOverrideLookup.body.data.effectiveSource, 'manual_override');

    // Clear override -> reverts to 86.25 provider rate
    const clearRes = await request(app)
      .delete('/api/admin/currency/override')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'End of audit check' });
    assert.strictEqual(clearRes.status, 200);
    assert.strictEqual(clearRes.body.data.exchangeRate, 86.25);
    assert.strictEqual(clearRes.body.data.isOverrideActive, false);

    // Automatic expiry check
    await CurrencyRateOverride.create({
      baseCurrency: 'USD',
      targetCurrency: 'INR',
      overrideRate: 92.5,
      reason: 'Short test override',
      expiresAt: new Date(Date.now() - 5000), // already expired
      isActive: true,
      createdBy: adminUser.id
    });
    currencyRateService.invalidateCache();
    const afterExpiry = await currencyRateService.getEffectiveExchangeRate({ forceDb: true });
    assert.strictEqual(afterExpiry.exchangeRate, 86.25);
    assert.strictEqual(afterExpiry.isOverrideActive, false);

    const historyRes = await request(app)
      .get('/api/admin/currency/history?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(historyRes.status, 200);
    assert.ok(Array.isArray(historyRes.body.data.rows) && historyRes.body.data.rows.length >= 3);
    console.log('   ✓ Manual override lifecycle, auto-expiry, and audit history passed');

    console.log('6. Testing Report Builder V2 snapshot currency freeze across Summary/Analytical/Detailed & PDF/DOCX/PPTX...');
    await currencyRateService.setManualOverride({
      rate: 85.25,
      reason: 'Snapshot A freeze check',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      actorUser: adminUser
    });

    const snapAId = `snap_fx_test_${Date.now()}`;
    createdReportSnapshotIds.push(snapAId);
    const snapA = await calculateReportAnalytics(
      {
        snapshotId: snapAId,
        reportType: 'analytical',
        outputFormat: 'pdf',
        scopeConfig: { academicYears: ['2024-25'] }
      },
      {},
      adminUser
    );
    assert.strictEqual(snapA.meta.currencySnapshot.exchangeRate, 85.25);
    assert.strictEqual(snapA.meta.currencySnapshot.effectiveSource, 'manual_override');
    const savedSnapAFundingUsd = snapA.metrics.externalFunding.totalFundingUsdFormatted;

    // Export PDF, DOCX, PPTX from Snap A
    const pdfExport = await generateReportBuilderExport({ snapshotId: snapAId, reportType: 'analytical', outputFormat: 'pdf' }, {}, adminUser);
    const docxExport = await generateReportBuilderExport({ snapshotId: snapAId, reportType: 'analytical', outputFormat: 'docx' }, {}, adminUser);
    const pptxExport = await generateReportBuilderExport({ snapshotId: snapAId, reportType: 'analytical', outputFormat: 'pptx' }, {}, adminUser);
    assert.ok(Buffer.isBuffer(pdfExport.buffer) && pdfExport.buffer.length > 1000);
    assert.ok(Buffer.isBuffer(docxExport.buffer) && docxExport.buffer.length > 1000);
    assert.ok(Buffer.isBuffer(pptxExport.buffer) && pptxExport.buffer.length > 1000);
    assert.strictEqual(pptxExport.reportData.meta.currencySnapshot.exchangeRate, 85.25);

    // Mutate central FX rate to 91.50 AFTER Snapshot A was created
    await currencyRateService.setManualOverride({
      rate: 91.50,
      reason: 'Snapshot B updated rate check',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      actorUser: adminUser
    });

    // Historical Snapshot A must remain frozen at 85.25
    const reloadedSnapA = await calculateReportAnalytics(
      { snapshotId: snapAId, forceRefresh: false },
      {},
      adminUser
    );
    assert.strictEqual(reloadedSnapA.meta.currencySnapshot.exchangeRate, 85.25);
    assert.strictEqual(reloadedSnapA.metrics.externalFunding.totalFundingUsdFormatted, savedSnapAFundingUsd);

    // New Snapshot B picks up 91.50
    const snapBId = `snap_fx_test_b_${Date.now()}`;
    createdReportSnapshotIds.push(snapBId);
    const snapB = await calculateReportAnalytics(
      {
        snapshotId: snapBId,
        reportType: 'summary',
        outputFormat: 'pptx',
        scopeConfig: { academicYears: ['2024-25'] }
      },
      {},
      adminUser
    );
    assert.strictEqual(snapB.meta.currencySnapshot.exchangeRate, 91.5);
    console.log('   ✓ Report snapshot FX immutability & multi-format exports passed');
  } finally {
    // Cleanup synthetic test artifacts cleanly
    if (createdReportSnapshotIds.length > 0) {
      await ReportHistory.destroy({ where: { snapshotId: createdReportSnapshotIds } }).catch(() => {});
      await ReportSnapshot.destroy({ where: { snapshotId: createdReportSnapshotIds } }).catch(() => {});
    }
    await CurrencyRateHistory.destroy({ where: { created_at: { [require('sequelize').Op.gte]: testStartTime } } }).catch(() => {});
    await AuditLog.destroy({ where: { module: 'currency_management', createdAt: { [require('sequelize').Op.gte]: testStartTime } } }).catch(() => {});
    await CurrencyRateOverride.destroy({ where: {} }).catch(() => {});
    await CurrencyRateState.destroy({ where: {} }).catch(() => {});

    for (const st of prevStates) {
      await CurrencyRateState.create(st).catch(() => {});
    }
    for (const ov of prevOverrides) {
      await CurrencyRateOverride.create(ov).catch(() => {});
    }
    currencyRateService.invalidateCache();

    if (createdAdmin && adminUser) await adminUser.destroy().catch(() => {});
    if (createdFaculty && facultyUser) await facultyUser.destroy().catch(() => {});
    await sequelize.close().catch(() => {});
  }
}

async function main() {
  try {
    await testProviderValidationAndRetries();
    testDecimalConversions();
    await runDatabaseAndIntegrationTests();
    console.log('\n🎉 ALL CENTRAL CURRENCY MANAGEMENT TESTS PASSED!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ CENTRAL CURRENCY TEST FAILURE:', err);
    process.exit(1);
  }
}

main();
