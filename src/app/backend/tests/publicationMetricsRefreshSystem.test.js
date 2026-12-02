'use strict';

process.env.NODE_ENV = 'development';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { Op } = require('sequelize');
const app = require('../server');
const { sequelize } = require('../config/database');
const {
  User,
  Publication,
  JournalMaster,
  JournalMetricHistory,
  PublicationMetricsRefreshJob,
  PublicationMetricsRefreshDetail,
  JournalMetricAuditLog,
  AuditLog
} = require('../models');
const {
  groupEligiblePublicationsByUniqueJournal,
  evaluatePublicationEligibility
} = require('../services/journalIdentificationService');
const {
  PublicationMetricsRefreshService,
  validateMetricsPayload
} = require('../services/publicationMetricsRefreshService');
const scopusService = require('../services/scopusService');

function makeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );
}

async function runTests() {
  console.log('🧪 Starting Publication Metrics & Year-wise Quartile Refresh Tests...\n');
  await sequelize.authenticate();

  const createdUserIds = [];
  const createdPubIds = [];
  const createdJobIds = [];
  const createdJournalIds = [];
  const testMarker = `PMRS_${Date.now()}`;

  try {
    // 1. Permission & RBAC tests
    console.log('1. Testing System Admin RBAC enforcement...');
    let sysAdmin = await User.findOne({ where: { role: 'system_admin', isActive: true } });
    if (!sysAdmin) {
      sysAdmin = await User.create({
        name: 'Test System Admin',
        email: `pmrs_sysadmin_${Date.now()}@christuniversity.in`,
        password: 'TempPassword#123',
        role: 'system_admin',
        isActive: true
      });
      createdUserIds.push(sysAdmin.id);
    }

    let coordinatorUser = await User.findOne({ where: { role: 'coordinator', isActive: true } });
    if (!coordinatorUser) {
      coordinatorUser = await User.create({
        name: 'Test Coordinator',
        email: `pmrs_coord_${Date.now()}@christuniversity.in`,
        password: 'TempPassword#123',
        role: 'coordinator',
        isActive: true
      });
      createdUserIds.push(coordinatorUser.id);
    }

    const sysAdminToken = makeToken(sysAdmin);
    const coordToken = makeToken(coordinatorUser);

    const unauthRes = await request(app).post('/api/publications/metrics-refresh/start').send({});
    assert.strictEqual(unauthRes.status, 401, 'Unauthenticated request must return 401');

    const coordStartRes = await request(app)
      .post('/api/publications/metrics-refresh/start')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({});
    assert.strictEqual(coordStartRes.status, 403, 'Non-System Admin coordinator must return 403');
    assert.strictEqual(coordStartRes.body.code, 'SYSTEM_ADMIN_REQUIRED');

    const coordHistRes = await request(app)
      .get('/api/publications/metrics-refresh/jobs')
      .set('Authorization', `Bearer ${coordToken}`);
    assert.strictEqual(coordHistRes.status, 403);

    const sysActiveRes = await request(app)
      .get('/api/publications/metrics-refresh/active')
      .set('Authorization', `Bearer ${sysAdminToken}`);
    assert.strictEqual(sysActiveRes.status, 200);
    console.log('   ✓ System Admin RBAC enforcement passed');

    // 2. Journal eligibility & deduplication rules
    console.log('2. Testing eligibility & unique journal deduplication...');
    const samplePubs = [
      { id: 'p1', journalType: 'Scopus', journalName: 'Journal of Alpha', issn: '1234-5678', publicationYear: '2022' },
      { id: 'p2', journalType: 'Scopus', journalName: 'journal of alpha', issn: '12345678', publicationYear: '2024' },
      { id: 'p3', journalType: 'WoS (Web of Science)', journalName: 'WoS Only Journal', issn: '9999-8888', publicationYear: '2023' },
      { id: 'p4', journalType: 'Conference Proceedings', journalName: 'ICSE Proceedings', customFields: { documentType: 'Conference' } }
    ];
    assert.strictEqual(evaluatePublicationEligibility(samplePubs[0]).eligible, true);
    assert.strictEqual(evaluatePublicationEligibility(samplePubs[2]).eligible, false);
    assert.strictEqual(evaluatePublicationEligibility(samplePubs[3]).eligible, false);

    const grouped = groupEligiblePublicationsByUniqueJournal(samplePubs);
    assert.strictEqual(grouped.eligibleCount, 2);
    assert.strictEqual(grouped.nonEligibleCount, 2);
    assert.strictEqual(grouped.uniqueJournals.length, 1, 'Duplicate ISSN journals across years must deduplicate into 1');
    console.log('   ✓ Eligibility & deduplication passed');

    // 3. Persistence, year-wise quartiles, category separation, idempotency, failure preservation & citation isolation
    console.log('3. Testing year-wise metrics persistence, preservation & citation isolation...');
    const p2022 = await Publication.create({
      authorName: 'Dr Test Author',
      title: `${testMarker} Multi-Year Journal Paper 2022`,
      journalName: `${testMarker} Journal One`,
      journalType: 'Scopus',
      department: 'Computer Science and Engineering',
      academicYear: '2022-23',
      publicationYear: '2022',
      issn: '8888-111X',
      citationCount: 42,
      citationStatus: 'Available',
      quartile: 'Q3',
      quartileStatus: 'Available',
      createdBy: sysAdmin.id
    });
    const p2024 = await Publication.create({
      authorName: 'Dr Test Author',
      title: `${testMarker} Multi-Year Journal Paper 2024`,
      journalName: `${testMarker} Journal One`,
      journalType: 'Scopus',
      department: 'Computer Science and Engineering',
      academicYear: '2024-25',
      publicationYear: '2024',
      issn: '8888111X', // Unnormalized duplicate format -> must share unique fetch!
      citationCount: 19,
      citationStatus: 'Available',
      quartile: null,
      quartileStatus: 'Pending',
      createdBy: sysAdmin.id
    });
    const pProtected = await Publication.create({
      authorName: 'Dr Fallback Test',
      title: `${testMarker} Protected Existing Quartile Paper`,
      journalName: `${testMarker} Failing API Journal`,
      journalType: 'Scopus',
      department: 'Computer Science and Engineering',
      academicYear: '2024-25',
      publicationYear: '2024',
      issn: '7777-2222',
      citationCount: 7,
      quartile: 'Q1',
      quartileStatus: 'Available',
      citeScoreValue: 9.4,
      citeScoreYear: 2023,
      createdBy: sysAdmin.id
    });
    const pAmbiguous = await Publication.create({
      authorName: 'Dr Ambiguous Test',
      title: `${testMarker} Ambiguous Title Only Paper`,
      journalName: `${testMarker} Generic Advances`,
      journalType: 'Scopus',
      department: 'Computer Science and Engineering',
      academicYear: '2024-25',
      publicationYear: '2024',
      issn: null,
      quartile: 'Q2',
      quartileStatus: 'Available',
      createdBy: sysAdmin.id
    });
    createdPubIds.push(p2022.id, p2024.id, pProtected.id, pAmbiguous.id);

    // Stub scopusClient so test inspects ONLY our 4 controlled test records without hitting all 1068 real rows
    let journalOneFetchCalls = 0;
    let currentCiteScore2024 = 11.2;

    const fakeScopus = {
      searchJournalCandidates: async (title) => {
        if (title.includes('Generic Advances')) {
          return [
            { sourceTitle: `${title} Series A`, scopusSourceId: '10001' },
            { sourceTitle: `${title} Series B`, scopusSourceId: '10002' }
          ];
        }
        return [];
      },
      retrieveJournalMetrics: async ({ issn, journalTitle }) => {
        if (issn === '8888-111X' || journalTitle.includes('Journal One')) {
          journalOneFetchCalls++;
          return {
            success: true,
            status: 'Available',
            scopusSourceId: `SRC_${testMarker}`,
            sourceTitle: `${testMarker} Journal One`,
            issn: '8888-111X',
            eIssn: '8888-1128',
            publisher: 'Test Academic Press',
            sourceType: 'Journal',
            scopusUrl: 'https://www.scopus.com/sourceid/99999',
            sjrByYear: { 2022: 0.72, 2024: 1.45 },
            snipByYear: { 2022: 1.15, 2024: 1.88 },
            citeScoresByYear: {
              2022: {
                year: 2022,
                status: 'Complete',
                citeScore: 5.4,
                scholarlyOutput: 120,
                bestQuartile: 'Q2',
                categories: [
                  { category: 'Computer Science Applications', code: '1706', rank: 180, rankTotal: 600, percentile: 70, quartile: 'Q2' },
                  { category: 'Information Systems', code: '1710', rank: 160, rankTotal: 400, percentile: 60, quartile: 'Q2' }
                ]
              },
              2024: {
                year: 2024,
                status: 'Complete',
                citeScore: currentCiteScore2024,
                scholarlyOutput: 155,
                bestQuartile: 'Q1',
                categories: [
                  { category: 'Computer Science Applications', code: '1706', rank: 45, rankTotal: 700, percentile: 93.5, quartile: 'Q1' },
                  { category: 'Software Engineering', code: '1712', rank: 130, rankTotal: 500, percentile: 74, quartile: 'Q2' }
                ]
              }
            }
          };
        }
        return {
          success: false,
          status: 'Lookup Failed',
          message: 'Simulated API outage HTTP 503'
        };
      }
    };

    const scopedPubRepo = {
      findAll: async ({ offset = 0 } = {}) => {
        if (offset > 0) return [];
        return Publication.findAll({ where: { id: { [Op.in]: createdPubIds } }, order: [['createdAt', 'ASC']] });
      },
      update: async (...args) => Publication.update(...args)
    };

    const testService = new PublicationMetricsRefreshService({
      scopus: fakeScopus,
      Publication: scopedPubRepo,
      maxRetries: 0
    });

    const job1 = await testService.startBackgroundRefresh({ actorUser: sysAdmin, triggerType: 'manual', runInline: true });
    createdJobIds.push(job1.id);

    assert.strictEqual(journalOneFetchCalls, 1, 'Unique journal with normalized/unnormalized ISSNs must be fetched ONLY ONCE');
    assert.strictEqual(job1.totalPublicationsExamined, 4);
    assert.strictEqual(job1.uniqueJournalsIdentified, 3);
    assert.strictEqual(job1.journalsProcessed, 3);
    assert.strictEqual(job1.status, 'completed_with_exceptions');

    // Verify year-wise assignment on Publication rows + citation isolation
    await p2022.reload();
    await p2024.reload();
    await pProtected.reload();
    await pAmbiguous.reload();
    createdJournalIds.push(p2022.journalMasterId);

    assert.strictEqual(p2022.quartile, 'Q2', '2022 publication must receive 2022 historical Q2 quartile, NOT 2024 Q1');
    assert.strictEqual(p2022.citeScoreYear, 2022);
    assert.strictEqual(Number(p2022.citeScoreValue), 5.4);
    assert.strictEqual(p2022.citationCount, 42, 'Citation count MUST remain untouched');

    assert.strictEqual(p2024.quartile, 'Q1', '2024 publication must receive 2024 Q1');
    assert.strictEqual(p2024.citeScoreYear, 2024);
    assert.strictEqual(Number(p2024.citeScoreValue), 11.2);
    assert.strictEqual(p2024.citationCount, 19, 'Citation count MUST remain untouched');

    // Protected existing metrics must NOT be erased by API failure or ambiguity
    assert.strictEqual(pProtected.quartile, 'Q1', 'Failed API lookup must preserve existing Q1');
    assert.strictEqual(Number(pProtected.citeScoreValue), 9.4, 'Failed API lookup must preserve existing CiteScore');
    assert.strictEqual(pAmbiguous.quartile, 'Q2', 'Ambiguous match must preserve existing Q2');
    assert.strictEqual(pAmbiguous.metricsVerificationStatus, 'ambiguous');

    // Verify historical year + multi-category rows preserved in Supabase table
    const histRows = await JournalMetricHistory.findAll({ where: { journalId: p2022.journalMasterId } });
    const q2022Cats = histRows.filter((r) => r.metricName === 'CiteScoreQuartile' && r.metricYear === 2022);
    const q2024Cats = histRows.filter((r) => r.metricName === 'CiteScoreQuartile' && r.metricYear === 2024);
    assert.strictEqual(q2022Cats.length, 2, '2022 subject categories preserved independently');
    assert.strictEqual(q2024Cats.length, 2, '2024 subject categories preserved independently');
    assert.ok(histRows.some((r) => r.metricName === 'SJR' && r.metricYear === 2022 && Number(r.metricValue) === 0.72));
    assert.ok(histRows.some((r) => r.metricName === 'SNIP' && r.metricYear === 2024 && Number(r.metricValue) === 1.88));

    // Re-run identical refresh -> idempotent zero changes & zero duplicate history rows
    const countBefore = histRows.length;
    const job2 = await testService.startBackgroundRefresh({ actorUser: sysAdmin, triggerType: 'manual', runInline: true });
    createdJobIds.push(job2.id);
    const countAfter = await JournalMetricHistory.count({ where: { journalId: p2022.journalMasterId } });
    assert.strictEqual(countAfter, countBefore, 'Identical re-refresh must not duplicate metric history rows');
    assert.strictEqual(job2.metricsUpdated, 0);
    assert.strictEqual(job2.metricsInserted, 0);

    // Verified replacement -> updates new value AND stores previousValue + JournalMetricAuditLog
    currentCiteScore2024 = 12.6;
    const job3 = await testService.startBackgroundRefresh({ actorUser: sysAdmin, triggerType: 'manual', runInline: true });
    createdJobIds.push(job3.id);
    const updatedRow = await JournalMetricHistory.findOne({
      where: {
        journalId: p2022.journalMasterId,
        metricName: 'CiteScore',
        metricYear: 2024
      }
    });
    assert.strictEqual(Number(updatedRow.metricValue), 12.6);
    assert.strictEqual(updatedRow.previousValue.metricValue, 11.2, 'Previous CiteScore preserved in previousValue');
    const auditLogsCount = await JournalMetricAuditLog.count({ where: { refreshJobId: job3.id } });
    assert.ok(auditLogsCount >= 2, 'Audit log recorded metric history and publication change');

    // Verify API details & journal history endpoint work with persisted job IDs
    const jobApiRes = await request(app)
      .get(`/api/publications/metrics-refresh/jobs/${job1.id}/details`)
      .set('Authorization', `Bearer ${sysAdminToken}`);
    assert.strictEqual(jobApiRes.status, 200);
    assert.strictEqual(jobApiRes.body.data.rows.length, 3);

    const jHistRes = await request(app)
      .get(`/api/publications/journals/${p2022.journalMasterId}/history`)
      .set('Authorization', `Bearer ${coordToken}`);
    assert.strictEqual(jHistRes.status, 200);
    assert.ok(jHistRes.body.history.length >= countBefore);
    console.log('   ✓ Persistence, year-wise quartiles, idempotency, failure preservation, and API history passed');

    // 4. Live Elsevier Serial Title API response compatibility test
    if (String(process.env.ELSEVIER_API_KEY || '').trim()) {
      console.log('4. Verifying live Elsevier Serial Title CiteScore payload against validateMetricsPayload...');
      const liveMetrics = await scopusService.retrieveJournalMetrics({
        issn: '0167-739X', // Future Generation Computer Systems
        journalTitle: 'Future Generation Computer Systems'
      });
      if (liveMetrics.success) {
        const validation = validateMetricsPayload(liveMetrics);
        assert.strictEqual(validation.valid, true, 'Live Elsevier payload must pass strict validator');
        assert.ok(Object.keys(liveMetrics.citeScoresByYear || {}).length > 0);
        console.log(`   ✓ Live Elsevier verification passed (${Object.keys(liveMetrics.citeScoresByYear).length} historical years retrieved)`);
      } else {
        console.log(`   ℹ Live Elsevier check returned non-success status cleanly: ${liveMetrics.status} - ${liveMetrics.message}`);
      }
    }

    console.log('\n🎉 ALL PUBLICATION METRICS REFRESH SYSTEM TESTS PASSED!');
  } finally {
    // Cleanup synthetic test records
    if (createdJournalIds.length > 0) {
      const uniqueJIds = Array.from(new Set(createdJournalIds.filter(Boolean)));
      await JournalMetricAuditLog.destroy({ where: { journalId: { [Op.in]: uniqueJIds } } }).catch(() => {});
      await JournalMetricHistory.destroy({ where: { journalId: { [Op.in]: uniqueJIds } } }).catch(() => {});
    }
    if (createdJobIds.length > 0) {
      await PublicationMetricsRefreshDetail.destroy({ where: { refreshJobId: { [Op.in]: createdJobIds } } }).catch(() => {});
      await JournalMetricAuditLog.destroy({ where: { refreshJobId: { [Op.in]: createdJobIds } } }).catch(() => {});
      await PublicationMetricsRefreshJob.destroy({ where: { id: { [Op.in]: createdJobIds } } }).catch(() => {});
    }
    if (createdPubIds.length > 0) {
      await Publication.destroy({ where: { id: { [Op.in]: createdPubIds } } }).catch(() => {});
    }
    await JournalMaster.destroy({ where: { journalTitle: { [Op.like]: `%${testMarker}%` } } }).catch(() => {});
    await AuditLog.destroy({ where: { module: 'publications', description: { [Op.like]: `%Publication Metrics Refresh%` } } }).catch(() => {});
    if (createdUserIds.length > 0) {
      await User.destroy({ where: { id: { [Op.in]: createdUserIds } } }).catch(() => {});
    }
    await sequelize.close().catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('\n❌ PUBLICATION METRICS REFRESH TEST FAILURE:', err);
  process.exit(1);
});
