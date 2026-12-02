'use strict';

/**
 * Publication Metrics & Year-wise Quartile Refresh Service
 * Handles System Admin-initiated full-repository background refresh:
 * - Scans ALL eligible publications across all academic years
 * - Deduplicates into unique journals
 * - Prevents duplicate / ambiguous title-only misattributions
 * - Validates Elsevier responses with bounded retry & backoff
 * - Persists verified historical metrics & subject-category quartiles into Supabase
 * - Preserves existing values when external data is unavailable or failed
 * - Never touches citation counts or citation refresh schedules
 */

const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const {
  Publication,
  ScopusSource,
  JournalMaster,
  JournalMetricHistory,
  PublicationMetricsRefreshJob,
  PublicationMetricsRefreshDetail,
  JournalMetricAuditLog,
  AuditLog
} = require('../models');
const scopusService = require('./scopusService');
const {
  normalizeJournalTitle,
  groupEligiblePublicationsByUniqueJournal,
  extractPublicationYear
} = require('./journalIdentificationService');

const ACTIVE_JOB_STATUSES = [
  'pending',
  'initializing',
  'scanning_publications',
  'identifying_journals',
  'fetching_metrics',
  'validating_responses',
  'updating_database',
  'generating_summary'
];

const SOURCE_SERIAL_CITESCORE = 'Elsevier Scopus Serial Title API (CiteScore)';
const SOURCE_SERIAL_SJR = 'Elsevier Scopus Serial Title API (SJR)';
const SOURCE_SERIAL_SNIP = 'Elsevier Scopus Serial Title API (SNIP)';
const SOURCE_SERIAL_OUTPUT = 'Elsevier Scopus Serial Title API (Scholarly Output)';
const REFRESH_LOCK_KEY = 'iqac_publication_metrics_refresh_job';
const VALID_QUARTILES = new Set(['Q1', 'Q2', 'Q3', 'Q4']);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientLookupResult(res) {
  if (!res || res.success) return false;
  const msg = String(res.message || '').toLowerCase();
  return (
    msg.includes('http error 5') ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('timeout') ||
    msg.includes('abort') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed') ||
    msg.includes('network')
  );
}

/**
 * Strictly validates normalized metrics payload before DB writes.
 */
function validateMetricsPayload(metrics) {
  if (!metrics || !metrics.success) {
    return { valid: false, reason: metrics?.message || 'Unsuccessful provider response' };
  }
  const sourceId = metrics.scopusSourceId ? String(metrics.scopusSourceId).trim() : null;
  const title = metrics.sourceTitle ? String(metrics.sourceTitle).trim() : null;

  if (!title) {
    return { valid: false, reason: 'Provider response missing verified journal title' };
  }
  if (!sourceId && !metrics.issn && !metrics.eIssn) {
    return { valid: false, reason: 'Provider response missing verifiable source identifier or ISSN' };
  }

  const citeScoresByYear = metrics.citeScoresByYear && typeof metrics.citeScoresByYear === 'object'
    ? metrics.citeScoresByYear
    : {};
  const sjrByYear = metrics.sjrByYear && typeof metrics.sjrByYear === 'object' ? metrics.sjrByYear : {};
  const snipByYear = metrics.snipByYear && typeof metrics.snipByYear === 'object' ? metrics.snipByYear : {};
  const scholarlyOutputByYear = metrics.scholarlyOutputByYear && typeof metrics.scholarlyOutputByYear === 'object'
    ? metrics.scholarlyOutputByYear
    : {};

  const hasAnyMetric =
    Object.keys(citeScoresByYear).length > 0 ||
    Object.keys(sjrByYear).length > 0 ||
    Object.keys(snipByYear).length > 0 ||
    Object.keys(scholarlyOutputByYear).length > 0;

  if (!hasAnyMetric) {
    return { valid: false, reason: 'Provider response contained zero verified historical metrics' };
  }

  return { valid: true };
}

/**
 * Selects verified year-wise CiteScore & quartile matching publication's publication year
 * using the existing approved selectYearData rule without silently downgrading verified values.
 */
function resolvePublicationYearMetric(citeScoresByYear, pubYear) {
  if (!citeScoresByYear || typeof citeScoresByYear !== 'object') return null;

  // Use exact publication year if available in year-wise history
  if (pubYear && citeScoresByYear[pubYear]) {
    const yd = citeScoresByYear[pubYear];
    return {
      citeScoreYear: pubYear,
      citeScoreValue: yd.citeScore !== undefined && yd.citeScore !== null ? Number(yd.citeScore) : null,
      quartile: VALID_QUARTILES.has(yd.bestQuartile) ? yd.bestQuartile : null,
      categories: Array.isArray(yd.categories) ? yd.categories : [],
      metricStatus: yd.status || 'Complete',
      exactYearMatch: true
    };
  }

  // Fallback strictly matching existing approved complete-year rule in scopusService.selectYearData
  const years = Object.keys(citeScoresByYear)
    .map(Number)
    .filter((y) => Number.isInteger(y) && y > 1900)
    .sort((a, b) => b - a);
  if (years.length === 0) return null;

  const completeYear = years.find((y) => String(citeScoresByYear[y]?.status || '').toLowerCase() === 'complete');
  const chosenYear = completeYear || years[0];
  const chosen = citeScoresByYear[chosenYear];
  return {
    citeScoreYear: chosenYear,
    citeScoreValue: chosen.citeScore !== undefined && chosen.citeScore !== null ? Number(chosen.citeScore) : null,
    quartile: VALID_QUARTILES.has(chosen.bestQuartile) ? chosen.bestQuartile : null,
    categories: Array.isArray(chosen.categories) ? chosen.categories : [],
    metricStatus: chosen.status || 'Complete',
    exactYearMatch: false
  };
}

class PublicationMetricsRefreshService {
  constructor(deps = {}) {
    this.sequelize = deps.sequelize || sequelize;
    this.scopus = deps.scopus || scopusService;
    this.Publication = deps.Publication || Publication;
    this.ScopusSource = deps.ScopusSource || ScopusSource;
    this.JournalMaster = deps.JournalMaster || JournalMaster;
    this.JournalMetricHistory = deps.JournalMetricHistory || JournalMetricHistory;
    this.RefreshJob = deps.RefreshJob || PublicationMetricsRefreshJob;
    this.RefreshDetail = deps.RefreshDetail || PublicationMetricsRefreshDetail;
    this.MetricAuditLog = deps.MetricAuditLog || JournalMetricAuditLog;
    this.AuditLog = deps.AuditLog !== undefined ? deps.AuditLog : AuditLog;
    this.maxRetries = Number.isInteger(deps.maxRetries) ? deps.maxRetries : 2;
    this.baseRetryDelayMs = Number.isInteger(deps.baseRetryDelayMs) ? deps.baseRetryDelayMs : 450;
  }

  async getActiveJob() {
    return this.RefreshJob.findOne({
      where: { status: { [Op.in]: ACTIVE_JOB_STATUSES } },
      order: [['started_at', 'DESC']]
    });
  }

  async getActiveOrLatestJob() {
    const active = await this.getActiveJob();
    if (active) return active;
    return this.RefreshJob.findOne({ order: [['started_at', 'DESC']] });
  }

  async getJobById(jobId) {
    return this.RefreshJob.findByPk(jobId);
  }

  async listJobs({ page = 1, limit = 15 } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const { rows, count } = await this.RefreshJob.findAndCountAll({
      order: [['started_at', 'DESC']],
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

  async getJobDetails(jobId, { page = 1, limit = 25, status = 'all' } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
    const where = { refreshJobId: jobId };
    if (status && status !== 'all') {
      where.status = status;
    }

    const { rows, count } = await this.RefreshDetail.findAndCountAll({
      where,
      order: [['processed_at', 'DESC']],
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

  async getJournalMetricHistory(journalId) {
    const journal = await this.JournalMaster.findByPk(journalId);
    if (!journal) return null;
    const history = await this.JournalMetricHistory.findAll({
      where: { journalId },
      order: [['metric_year', 'DESC'], ['metric_name', 'ASC'], ['subject_category', 'ASC']]
    });
    return { journal, history };
  }

  async requestCancellation(jobId) {
    const job = await this.RefreshJob.findByPk(jobId);
    if (!job) return null;
    if (!ACTIVE_JOB_STATUSES.includes(job.status)) {
      return { alreadyFinished: true, job };
    }
    await job.update({ cancelRequested: true, currentStage: 'Cancelling after current journal...' });
    return { alreadyFinished: false, job };
  }

  /**
   * Starts a background publication metrics refresh job safely with concurrency protection.
   */
  async startBackgroundRefresh({ actorUser = null, triggerType = 'manual', runInline = false } = {}) {
    if (!String(process.env.ELSEVIER_API_KEY || '').trim() && !this._hasCustomScopusMock()) {
      const err = new Error('ELSEVIER_API_KEY is not configured on the backend server.');
      err.code = 'ELSEVIER_API_KEY_MISSING';
      err.statusCode = 503;
      throw err;
    }

    const job = await this.sequelize.transaction(async (transaction) => {
      const [lockRows] = await this.sequelize.query(
        'SELECT pg_try_advisory_xact_lock(hashtext(:lockKey)) AS acquired;',
        { replacements: { lockKey: REFRESH_LOCK_KEY }, transaction }
      );
      if (!lockRows?.[0]?.acquired) {
        const err = new Error('A Publication Metrics Refresh job lock is currently held.');
        err.code = 'REFRESH_ALREADY_RUNNING';
        err.statusCode = 409;
        throw err;
      }

      const active = await this.RefreshJob.findOne({
        where: { status: { [Op.in]: ACTIVE_JOB_STATUSES } },
        order: [['started_at', 'DESC']],
        transaction
      });

      if (active) {
        const err = new Error('A Publication Metrics Refresh job is already in progress.');
        err.code = 'REFRESH_ALREADY_RUNNING';
        err.statusCode = 409;
        err.activeJobId = active.id;
        throw err;
      }

      return this.RefreshJob.create({
        initiatedBy: actorUser?.id || null,
        initiatedByName: actorUser?.name || 'System Administrator',
        initiatedByEmail: actorUser?.email || null,
        triggerType,
        status: 'initializing',
        currentStage: 'Initializing refresh job',
        startedAt: new Date()
      }, { transaction });
    });

    if (this.AuditLog) {
      this.AuditLog.create({
        userId: actorUser?.id || null,
        adminUserId: actorUser?.id || null,
        adminIdentity: actorUser?.email || actorUser?.name || 'system',
        userName: actorUser?.name || 'System Administrator',
        userRole: actorUser?.role || 'admin',
        action: 'PUBLICATION_METRICS_REFRESH_STARTED',
        module: 'publications',
        entity: 'PublicationMetricsRefreshJob',
        affectedRecordId: job.id,
        description: `Started Publication Metrics Refresh job (${triggerType})`,
        result: 'Success'
      }).catch(() => {});
    }

    if (runInline) {
      await this.executeRefreshJob(job.id, actorUser);
      return this.RefreshJob.findByPk(job.id);
    }

    setImmediate(() => {
      this.executeRefreshJob(job.id, actorUser).catch((err) => {
        console.error(`[PubMetricsRefresh] Fatal unhandled error in job ${job.id}:`, err.message);
      });
    });

    return job;
  }

  _hasCustomScopusMock() {
    return this.scopus !== scopusService;
  }

  async _fetchWithRetry(fetchFn) {
    let attempt = 0;
    let lastResult = null;
    while (attempt <= this.maxRetries) {
      lastResult = await fetchFn();
      if (!isTransientLookupResult(lastResult) || attempt >= this.maxRetries) {
        return lastResult;
      }
      const delayMs = this.baseRetryDelayMs * (2 ** attempt);
      attempt += 1;
      await sleep(delayMs);
    }
    return lastResult;
  }

  async _findOrCreateJournalMaster({
    scopusSourceId,
    journalTitle,
    printIssn,
    eIssn,
    allIssns = [],
    publisher = null,
    sourceType = 'Journal',
    scopusUrl = null,
    verificationStatus = 'verified',
    ambiguityCandidates = [],
    scopusSourceRowId = null
  }, transaction) {
    const cleanTitle = String(journalTitle || '').trim() || 'Unknown Journal';
    const normTitle = normalizeJournalTitle(cleanTitle);

    let existing = null;
    if (scopusSourceId) {
      existing = await this.JournalMaster.findOne({
        where: { scopusSourceId: String(scopusSourceId).trim() },
        transaction
      });
    }
    if (!existing && (printIssn || eIssn || allIssns.length > 0)) {
      const issnCandidates = Array.from(new Set([printIssn, eIssn, ...allIssns].filter(Boolean)));
      if (issnCandidates.length > 0) {
        existing = await this.JournalMaster.findOne({
          where: {
            [Op.or]: [
              { normalizedIssn: { [Op.in]: issnCandidates } },
              { printIssn: { [Op.in]: issnCandidates } },
              { eIssn: { [Op.in]: issnCandidates } }
            ]
          },
          transaction
        });
      }
    }
    if (!existing && normTitle) {
      existing = await this.JournalMaster.findOne({
        where: { normalizedTitle: normTitle },
        transaction
      });
    }

    const payload = {
      scopusSourceId: scopusSourceId || existing?.scopusSourceId || null,
      journalTitle: cleanTitle,
      normalizedTitle: normTitle,
      printIssn: printIssn || existing?.printIssn || null,
      eIssn: eIssn || existing?.eIssn || null,
      normalizedIssn: printIssn || eIssn || existing?.normalizedIssn || null,
      alternateIssns: Array.from(new Set([...(existing?.alternateIssns || []), ...allIssns].filter(Boolean))),
      publisher: publisher || existing?.publisher || null,
      sourceType: sourceType || existing?.sourceType || 'Journal',
      scopusUrl: scopusUrl || existing?.scopusUrl || null,
      verificationStatus,
      ambiguityCandidates: ambiguityCandidates.length > 0 ? ambiguityCandidates : (existing?.ambiguityCandidates || []),
      scopusSourceRowId: scopusSourceRowId || existing?.scopusSourceRowId || null,
      lastVerifiedAt: verificationStatus === 'verified' ? new Date() : (existing?.lastVerifiedAt || null)
    };

    if (existing) {
      return existing.update(payload, { transaction });
    }
    return this.JournalMaster.create(payload, { transaction });
  }

  /**
   * Inserts or updates one historical metric row in journal_metrics_history
   * without erasing other metric years, providers, or subject categories.
   */
  async _upsertMetricHistoryRow({
    journalId,
    metricName,
    metricValue,
    metricUnit,
    metricYear,
    subjectCategory = 'All Subjects',
    subjectCode = null,
    quartile = null,
    rank = null,
    rankTotal = null,
    percentile = null,
    sourceName,
    sourceIdentifier,
    sourceUrl,
    metricStatus = 'Complete',
    jobId,
    actorUserId,
    transaction
  }) {
    if (!Number.isInteger(metricYear) || metricYear <= 1900) {
      return { action: 'skipped' };
    }

    const existing = await this.JournalMetricHistory.findOne({
      where: {
        journalId,
        metricName,
        metricYear,
        sourceName,
        subjectCategory
      },
      transaction
    });

    const newValNum = metricValue !== null && metricValue !== undefined ? Number(metricValue) : null;
    const newPctNum = percentile !== null && percentile !== undefined ? Number(percentile) : null;
    const newQuartile = quartile || null;

    if (!existing) {
      await this.JournalMetricHistory.create({
        journalId,
        metricName,
        metricValue: newValNum,
        metricUnit,
        metricYear,
        subjectCategory,
        subjectCode,
        quartile: newQuartile,
        rank,
        rankTotal,
        percentile: newPctNum,
        sourceName,
        sourceIdentifier,
        sourceUrl,
        metricStatus,
        verifiedStatus: 'verified',
        lastRefreshJobId: jobId,
        retrievedAt: new Date()
      }, { transaction });
      return { action: 'inserted' };
    }

    const oldValNum = existing.metricValue !== null && existing.metricValue !== undefined ? Number(existing.metricValue) : null;
    const oldQuartile = existing.quartile || null;
    const valueChanged = (oldValNum !== newValNum) || (oldQuartile !== newQuartile);

    if (!valueChanged) {
      await existing.update({ retrievedAt: new Date(), lastRefreshJobId: jobId }, { transaction });
      return { action: 'unchanged' };
    }

    // Preserve previous value on verified replacement + log immutable audit entry
    await existing.update({
      previousValue: {
        metricValue: oldValNum,
        quartile: oldQuartile,
        percentile: existing.percentile !== null ? Number(existing.percentile) : null,
        metricStatus: existing.metricStatus,
        supersededAt: new Date().toISOString()
      },
      metricValue: newValNum !== null ? newValNum : oldValNum,
      quartile: newQuartile || oldQuartile,
      rank: rank !== null ? rank : existing.rank,
      rankTotal: rankTotal !== null ? rankTotal : existing.rankTotal,
      percentile: newPctNum !== null ? newPctNum : existing.percentile,
      metricStatus,
      sourceIdentifier: sourceIdentifier || existing.sourceIdentifier,
      sourceUrl: sourceUrl || existing.sourceUrl,
      lastRefreshJobId: jobId,
      retrievedAt: new Date()
    }, { transaction });

    await this.MetricAuditLog.create({
      journalId,
      refreshJobId: jobId,
      metricName,
      metricYear,
      subjectCategory,
      previousValue: `${oldValNum ?? '—'}${oldQuartile ? ` (${oldQuartile})` : ''}`,
      newValue: `${newValNum ?? '—'}${newQuartile ? ` (${newQuartile})` : ''}`,
      previousSource: existing.sourceName,
      newSource: sourceName,
      updatedBy: actorUserId,
      verificationStatus: 'verified'
    }, { transaction });

    return { action: 'updated' };
  }

  /**
   * Executes the full multi-stage publication metrics refresh job.
   */
  async executeRefreshJob(jobId, actorUser = null) {
    const job = await this.RefreshJob.findByPk(jobId);
    if (!job) return null;

    const counters = {
      totalPublicationsExamined: 0,
      eligiblePublicationsCount: 0,
      nonEligibleSkippedCount: 0,
      uniqueJournalsIdentified: 0,
      journalsProcessed: 0,
      publicationsUpdated: 0,
      publicationsUnchanged: 0,
      metricsInserted: 0,
      metricsUpdated: 0,
      metricsUnchanged: 0,
      historicalRecordsPreserved: 0,
      verificationRequiredCount: 0,
      failedCount: 0
    };

    try {
      // Stage 2: Scanning all publications across all academic years via batched DB pagination
      await job.update({ status: 'scanning_publications', currentStage: 'Scanning all publications across all academic years' });

      const allPublications = [];
      const pageSize = 250;
      let offset = 0;
      while (true) {
        const batch = await this.Publication.findAll({
          order: [['createdAt', 'ASC']],
          limit: pageSize,
          offset
        });
        if (!batch || batch.length === 0) break;
        allPublications.push(...batch);
        offset += batch.length;
        if (batch.length < pageSize) break;
      }

      counters.totalPublicationsExamined = allPublications.length;

      // Stage 3: Identifying unique journals & enforcing eligibility rules
      await job.update({
        status: 'identifying_journals',
        currentStage: 'Identifying eligible records & deduplicating unique journals',
        totalPublicationsExamined: counters.totalPublicationsExamined
      });

      const {
        uniqueJournals,
        eligibleCount,
        nonEligibleCount,
        nonEligibleRecords
      } = groupEligiblePublicationsByUniqueJournal(allPublications);

      counters.eligiblePublicationsCount = eligibleCount;
      counters.nonEligibleSkippedCount = nonEligibleCount;
      counters.uniqueJournalsIdentified = uniqueJournals.length;

      // Mark non-eligible records cleanly without touching existing quartile/citations
      if (nonEligibleRecords.length > 0) {
        const nonEligIds = nonEligibleRecords.map((r) => r.id);
        await this.Publication.update(
          { metricsVerificationStatus: 'not_eligible' },
          { where: { id: { [Op.in]: nonEligIds } } }
        ).catch(() => {});
      }

      await job.update({
        status: 'fetching_metrics',
        currentStage: `Fetching metrics for ${uniqueJournals.length} unique journals`,
        eligiblePublicationsCount: counters.eligiblePublicationsCount,
        nonEligibleSkippedCount: counters.nonEligibleSkippedCount,
        uniqueJournalsIdentified: counters.uniqueJournalsIdentified
      });

      // Stage 4–6: Per unique journal: ambiguity check -> fetch -> validate -> transactional DB save
      for (const group of uniqueJournals) {
        await job.reload();
        if (job.cancelRequested) {
          await job.update({
            status: 'cancelled',
            currentStage: 'Cancelled by System Administrator',
            completedAt: new Date(),
            ...counters
          });
          return job;
        }

        const primaryIssn = group.printIssn;
        const secondaryIssn = group.eIssn;

        try {
          // Ambiguity guard: when matching solely by title (no scopusSourceId & no ISSN), inspect candidates first
          if (!group.scopusSourceId && !primaryIssn && group.journalTitle && typeof this.scopus.searchJournalCandidates === 'function') {
            const candidates = await this._fetchWithRetry(() => this.scopus.searchJournalCandidates(group.journalTitle));
            if (Array.isArray(candidates) && candidates.length > 1) {
              const normTarget = normalizeJournalTitle(group.journalTitle);
              const exactTitleMatches = candidates.filter((c) => normalizeJournalTitle(c.sourceTitle) === normTarget);

              if (exactTitleMatches.length !== 1) {
                await this.sequelize.transaction(async (transaction) => {
                  const jm = await this._findOrCreateJournalMaster({
                    journalTitle: group.journalTitle,
                    printIssn: null,
                    eIssn: null,
                    allIssns: [],
                    verificationStatus: 'ambiguous',
                    ambiguityCandidates: candidates.slice(0, 10)
                  }, transaction);

                  for (const pub of group.publications) {
                    await pub.update({
                      journalMasterId: jm.id,
                      metricsVerificationStatus: 'ambiguous',
                      lastMetricsRefreshAt: new Date()
                    }, { transaction });
                  }

                  await this.RefreshDetail.create({
                    refreshJobId: job.id,
                    journalId: jm.id,
                    journalTitle: group.journalTitle,
                    publicationsCount: group.publications.length,
                    matchedBy: 'ambiguous',
                    status: 'ambiguous',
                    verificationIssues: `Title matched ${candidates.length} candidate serials without unique exact title + ISSN.`,
                    previousValues: { existingQuartileCount: group.publications.filter((p) => Boolean(p.quartile)).length },
                    newValues: { candidates: candidates.slice(0, 5).map((c) => c.sourceTitle) }
                  }, { transaction });
                });

                counters.journalsProcessed++;
                counters.verificationRequiredCount++;
                counters.publicationsUnchanged += group.publications.length;
                await job.update({
                  journalsProcessed: counters.journalsProcessed,
                  verificationRequiredCount: counters.verificationRequiredCount,
                  publicationsUnchanged: counters.publicationsUnchanged
                });
                continue;
              }
              // Single unambiguous exact match found -> bind its verified scopusSourceId
              group.scopusSourceId = exactTitleMatches[0].scopusSourceId;
            }
          }

          await job.update({ currentStage: `Fetching & validating metrics: ${group.journalTitle.slice(0, 55)}` });

          const rawMetrics = await this._fetchWithRetry(() =>
            this.scopus.retrieveJournalMetrics({
              scopusSourceId: group.scopusSourceId,
              issn: primaryIssn || secondaryIssn,
              journalTitle: group.journalTitle
            })
          );

          const validation = validateMetricsPayload(rawMetrics);

          if (!validation.valid) {
            const isNotIndexed = rawMetrics?.status === 'Not Indexed';
            const detailStatus = isNotIndexed ? 'pending_verification' : 'source_unavailable';
            const jmStatus = isNotIndexed ? 'not_indexed' : 'source_unavailable';

            await this.sequelize.transaction(async (transaction) => {
              const jm = await this._findOrCreateJournalMaster({
                scopusSourceId: group.scopusSourceId,
                journalTitle: group.journalTitle,
                printIssn: primaryIssn,
                eIssn: secondaryIssn,
                allIssns: group.allIssns,
                verificationStatus: jmStatus
              }, transaction);

              // Preserve ALL existing verified quartile/CiteScore values!
              for (const pub of group.publications) {
                await pub.update({
                  journalMasterId: jm.id,
                  metricsVerificationStatus: jmStatus,
                  lastMetricsRefreshAt: new Date()
                }, { transaction });
              }

              await this.RefreshDetail.create({
                refreshJobId: job.id,
                journalId: jm.id,
                journalTitle: group.journalTitle,
                issn: primaryIssn,
                eIssn: secondaryIssn,
                scopusSourceId: group.scopusSourceId,
                publicationsCount: group.publications.length,
                matchedBy: group.matchedBy,
                status: detailStatus,
                failedMetrics: 1,
                verificationIssues: isNotIndexed ? validation.reason : null,
                errorDetails: !isNotIndexed ? validation.reason : null,
                previousValues: { preservedExisting: true },
                newValues: {}
              }, { transaction });
            });

            counters.journalsProcessed++;
            counters.publicationsUnchanged += group.publications.length;
            if (isNotIndexed) {
              counters.verificationRequiredCount++;
            } else {
              counters.failedCount++;
            }
            await job.update({
              journalsProcessed: counters.journalsProcessed,
              publicationsUnchanged: counters.publicationsUnchanged,
              verificationRequiredCount: counters.verificationRequiredCount,
              failedCount: counters.failedCount
            });
            continue;
          }

          // Valid verified response: transactionally persist historical metrics & update eligible publications
          const journalDelta = await this.sequelize.transaction(async (transaction) => {
            let scopusSourceRowId = null;
            if (rawMetrics.scopusSourceId && this.ScopusSource) {
              const scopusRow = await this.ScopusSource.findOne({
                where: { scopusSourceId: String(rawMetrics.scopusSourceId) },
                transaction
              });
              scopusSourceRowId = scopusRow?.id || null;
            }

            const jm = await this._findOrCreateJournalMaster({
              scopusSourceId: rawMetrics.scopusSourceId || group.scopusSourceId,
              journalTitle: rawMetrics.sourceTitle || group.journalTitle,
              printIssn: rawMetrics.issn || primaryIssn,
              eIssn: rawMetrics.eIssn || secondaryIssn,
              allIssns: [...group.allIssns, rawMetrics.issn, rawMetrics.eIssn].filter(Boolean),
              publisher: rawMetrics.publisher,
              sourceType: rawMetrics.sourceType,
              scopusUrl: rawMetrics.scopusUrl,
              verificationStatus: 'verified',
              scopusSourceRowId
            }, transaction);

            let jProcessed = 0;
            let jInserted = 0;
            let jUpdated = 0;
            let jUnchanged = 0;

            const existingYearsBefore = await this.JournalMetricHistory.count({
              where: { journalId: jm.id },
              transaction
            });

            // Persist Year-Wise CiteScore, ScholarlyOutput & Subject-Category Quartiles
            const citeScoresByYear = rawMetrics.citeScoresByYear || {};
            for (const [yrStr, yInfo] of Object.entries(citeScoresByYear)) {
              const yr = parseInt(yrStr, 10);
              if (!Number.isInteger(yr) || yr <= 1900) continue;

              if (yInfo.citeScore !== null && yInfo.citeScore !== undefined && Number.isFinite(Number(yInfo.citeScore))) {
                jProcessed++;
                const r = await this._upsertMetricHistoryRow({
                  journalId: jm.id,
                  metricName: 'CiteScore',
                  metricValue: Number(yInfo.citeScore),
                  metricUnit: 'score',
                  metricYear: yr,
                  subjectCategory: 'All Subjects',
                  quartile: VALID_QUARTILES.has(yInfo.bestQuartile) ? yInfo.bestQuartile : null,
                  sourceName: SOURCE_SERIAL_CITESCORE,
                  sourceIdentifier: rawMetrics.scopusSourceId,
                  sourceUrl: rawMetrics.scopusUrl,
                  metricStatus: yInfo.status || 'Complete',
                  jobId: job.id,
                  actorUserId: actorUser?.id || null,
                  transaction
                });
                if (r.action === 'inserted') jInserted++;
                else if (r.action === 'updated') jUpdated++;
                else if (r.action === 'unchanged') jUnchanged++;
              }

              if (yInfo.scholarlyOutput !== null && yInfo.scholarlyOutput !== undefined && Number.isFinite(Number(yInfo.scholarlyOutput))) {
                jProcessed++;
                const r = await this._upsertMetricHistoryRow({
                  journalId: jm.id,
                  metricName: 'ScholarlyOutput',
                  metricValue: Number(yInfo.scholarlyOutput),
                  metricUnit: 'documents',
                  metricYear: yr,
                  subjectCategory: 'All Subjects',
                  sourceName: SOURCE_SERIAL_OUTPUT,
                  sourceIdentifier: rawMetrics.scopusSourceId,
                  sourceUrl: rawMetrics.scopusUrl,
                  metricStatus: yInfo.status || 'Complete',
                  jobId: job.id,
                  actorUserId: actorUser?.id || null,
                  transaction
                });
                if (r.action === 'inserted') jInserted++;
                else if (r.action === 'updated') jUpdated++;
                else if (r.action === 'unchanged') jUnchanged++;
              }

              // Preserve EVERY verified subject category independently without overwriting
              const categories = Array.isArray(yInfo.categories) ? yInfo.categories : [];
              for (const cat of categories) {
                const catName = String(cat.category || 'General').trim() || 'General';
                if (!cat.quartile && (cat.percentile === null || cat.percentile === undefined)) continue;
                jProcessed++;
                const r = await this._upsertMetricHistoryRow({
                  journalId: jm.id,
                  metricName: 'CiteScoreQuartile',
                  metricValue: cat.percentile !== null && cat.percentile !== undefined ? Number(cat.percentile) : null,
                  metricUnit: 'percentile',
                  metricYear: yr,
                  subjectCategory: catName,
                  subjectCode: cat.code || null,
                  quartile: VALID_QUARTILES.has(cat.quartile) ? cat.quartile : 'Not classified',
                  rank: cat.rank || null,
                  rankTotal: cat.rankTotal || null,
                  percentile: cat.percentile !== null && cat.percentile !== undefined ? Number(cat.percentile) : null,
                  sourceName: SOURCE_SERIAL_CITESCORE,
                  sourceIdentifier: rawMetrics.scopusSourceId,
                  sourceUrl: rawMetrics.scopusUrl,
                  metricStatus: yInfo.status || 'Complete',
                  jobId: job.id,
                  actorUserId: actorUser?.id || null,
                  transaction
                });
                if (r.action === 'inserted') jInserted++;
                else if (r.action === 'updated') jUpdated++;
                else if (r.action === 'unchanged') jUnchanged++;
              }
            }

            // Persist Year-Wise SJR
            for (const [yrStr, sjrVal] of Object.entries(rawMetrics.sjrByYear || {})) {
              const yr = parseInt(yrStr, 10);
              if (!Number.isInteger(yr) || yr <= 1900 || !Number.isFinite(Number(sjrVal))) continue;
              jProcessed++;
              const r = await this._upsertMetricHistoryRow({
                journalId: jm.id,
                metricName: 'SJR',
                metricValue: Number(sjrVal),
                metricUnit: 'score',
                metricYear: yr,
                subjectCategory: 'All Subjects',
                sourceName: SOURCE_SERIAL_SJR,
                sourceIdentifier: rawMetrics.scopusSourceId,
                sourceUrl: rawMetrics.scopusUrl,
                metricStatus: 'Complete',
                jobId: job.id,
                actorUserId: actorUser?.id || null,
                transaction
              });
              if (r.action === 'inserted') jInserted++;
              else if (r.action === 'updated') jUpdated++;
              else if (r.action === 'unchanged') jUnchanged++;
            }

            // Persist Year-Wise SNIP
            for (const [yrStr, snipVal] of Object.entries(rawMetrics.snipByYear || {})) {
              const yr = parseInt(yrStr, 10);
              if (!Number.isInteger(yr) || yr <= 1900 || !Number.isFinite(Number(snipVal))) continue;
              jProcessed++;
              const r = await this._upsertMetricHistoryRow({
                journalId: jm.id,
                metricName: 'SNIP',
                metricValue: Number(snipVal),
                metricUnit: 'score',
                metricYear: yr,
                subjectCategory: 'All Subjects',
                sourceName: SOURCE_SERIAL_SNIP,
                sourceIdentifier: rawMetrics.scopusSourceId,
                sourceUrl: rawMetrics.scopusUrl,
                metricStatus: 'Complete',
                jobId: job.id,
                actorUserId: actorUser?.id || null,
                transaction
              });
              if (r.action === 'inserted') jInserted++;
              else if (r.action === 'updated') jUpdated++;
              else if (r.action === 'unchanged') jUnchanged++;
            }

            // Update eligible publications mapped to this journal using year-specific verified data
            let pubsUpdated = 0;
            let pubsUnchanged = 0;
            const samplePrevValues = {};
            const sampleNewValues = {};

            for (const pub of group.publications) {
              const pubYear = extractPublicationYear(pub);
              const yearMetric = resolvePublicationYearMetric(citeScoresByYear, pubYear);

              const prevQuartile = pub.quartile || null;
              const prevCiteScore = pub.citeScoreValue !== null && pub.citeScoreValue !== undefined ? Number(pub.citeScoreValue) : null;
              const prevCiteScoreYear = pub.citeScoreYear || null;

              if (Object.keys(samplePrevValues).length === 0) {
                samplePrevValues.quartile = prevQuartile;
                samplePrevValues.citeScoreValue = prevCiteScore;
                samplePrevValues.citeScoreYear = prevCiteScoreYear;
              }

              // Update ONLY with verified non-null values; NEVER overwrite valid existing values with null or Q4
              const nextQuartile = yearMetric?.quartile || prevQuartile;
              const nextCiteScoreYear = yearMetric?.citeScoreYear || prevCiteScoreYear;
              const nextCiteScoreValue = yearMetric?.citeScoreValue !== null && yearMetric?.citeScoreValue !== undefined
                ? yearMetric.citeScoreValue
                : prevCiteScore;
              const nextSourceId = rawMetrics.scopusSourceId || pub.scopusSourceId || null;

              const changed =
                nextQuartile !== prevQuartile ||
                nextCiteScoreYear !== prevCiteScoreYear ||
                nextCiteScoreValue !== prevCiteScore ||
                nextSourceId !== pub.scopusSourceId;

              const sjrForYear = nextCiteScoreYear && rawMetrics.sjrByYear?.[nextCiteScoreYear] !== undefined
                ? rawMetrics.sjrByYear[nextCiteScoreYear]
                : null;
              const snipForYear = nextCiteScoreYear && rawMetrics.snipByYear?.[nextCiteScoreYear] !== undefined
                ? rawMetrics.snipByYear[nextCiteScoreYear]
                : null;

              const updatePayload = {
                journalMasterId: jm.id,
                lastMetricsRefreshAt: new Date(),
                metricsVerificationStatus: nextQuartile ? 'verified' : 'pending_verification',
                ...(nextSourceId && { scopusSourceId: nextSourceId }),
                ...(nextQuartile && { quartile: nextQuartile, quartileStatus: 'Available' }),
                ...(nextCiteScoreYear && { citeScoreYear: nextCiteScoreYear }),
                ...(nextCiteScoreValue !== null && nextCiteScoreValue !== undefined && { citeScoreValue: nextCiteScoreValue }),
                scopusEnrichment: {
                  ...(pub.scopusEnrichment && typeof pub.scopusEnrichment === 'object' ? pub.scopusEnrichment : {}),
                  sourceTitle: rawMetrics.sourceTitle,
                  issn: rawMetrics.issn,
                  eIssn: rawMetrics.eIssn,
                  publisher: rawMetrics.publisher,
                  sourceType: rawMetrics.sourceType,
                  categories: yearMetric?.categories || [],
                  sjr: sjrForYear,
                  snip: snipForYear,
                  metricStatus: yearMetric?.metricStatus || 'Complete',
                  exactYearMatch: yearMetric?.exactYearMatch ?? false,
                  lastEnrichedAt: new Date().toISOString(),
                  lastRefreshJobId: job.id
                }
              };

              await pub.update(updatePayload, { transaction });

              if (changed) {
                pubsUpdated++;
                await this.MetricAuditLog.create({
                  journalId: jm.id,
                  publicationId: pub.id,
                  refreshJobId: job.id,
                  metricName: 'PublicationQuartileAndCiteScore',
                  metricYear: nextCiteScoreYear,
                  subjectCategory: yearMetric?.categories?.[0]?.category || 'All Subjects',
                  previousValue: `Quartile=${prevQuartile ?? '—'}, CiteScore=${prevCiteScore ?? '—'} (${prevCiteScoreYear ?? '—'})`,
                  newValue: `Quartile=${nextQuartile ?? '—'}, CiteScore=${nextCiteScoreValue ?? '—'} (${nextCiteScoreYear ?? '—'})`,
                  previousSource: pub.quartileStatus || 'Prior State',
                  newSource: SOURCE_SERIAL_CITESCORE,
                  updatedBy: actorUser?.id || null,
                  verificationStatus: nextQuartile ? 'verified' : 'pending_verification'
                }, { transaction });
              } else {
                pubsUnchanged++;
              }

              if (Object.keys(sampleNewValues).length === 0) {
                sampleNewValues.quartile = nextQuartile;
                sampleNewValues.citeScoreValue = nextCiteScoreValue;
                sampleNewValues.citeScoreYear = nextCiteScoreYear;
                sampleNewValues.sjr = sjrForYear;
                sampleNewValues.snip = snipForYear;
              }
            }

            const detailStatus = jInserted > 0 || jUpdated > 0 || pubsUpdated > 0 ? 'updated' : 'unchanged';

            await this.RefreshDetail.create({
              refreshJobId: job.id,
              journalId: jm.id,
              journalTitle: rawMetrics.sourceTitle || group.journalTitle,
              issn: rawMetrics.issn || primaryIssn,
              eIssn: rawMetrics.eIssn || secondaryIssn,
              scopusSourceId: rawMetrics.scopusSourceId || group.scopusSourceId,
              publicationsCount: group.publications.length,
              matchedBy: group.matchedBy,
              status: detailStatus,
              metricsProcessed: jProcessed,
              metricsUpdated: jInserted + jUpdated,
              metricsUnchanged: jUnchanged,
              previousValues: samplePrevValues,
              newValues: sampleNewValues
            }, { transaction });

            return {
              jInserted,
              jUpdated,
              jUnchanged,
              pubsUpdated,
              pubsUnchanged,
              preservedCount: existingYearsBefore
            };
          });

          counters.journalsProcessed++;
          counters.metricsInserted += journalDelta.jInserted;
          counters.metricsUpdated += journalDelta.jUpdated;
          counters.metricsUnchanged += journalDelta.jUnchanged;
          counters.publicationsUpdated += journalDelta.pubsUpdated;
          counters.publicationsUnchanged += journalDelta.pubsUnchanged;
          counters.historicalRecordsPreserved += journalDelta.preservedCount;

          await job.update({
            journalsProcessed: counters.journalsProcessed,
            metricsInserted: counters.metricsInserted,
            metricsUpdated: counters.metricsUpdated,
            metricsUnchanged: counters.metricsUnchanged,
            publicationsUpdated: counters.publicationsUpdated,
            publicationsUnchanged: counters.publicationsUnchanged,
            historicalRecordsPreserved: counters.historicalRecordsPreserved
          });
        } catch (journalErr) {
          counters.journalsProcessed++;
          counters.failedCount++;
          counters.publicationsUnchanged += group.publications.length;

          await this.RefreshDetail.create({
            refreshJobId: job.id,
            journalTitle: group.journalTitle,
            issn: primaryIssn,
            eIssn: secondaryIssn,
            scopusSourceId: group.scopusSourceId,
            publicationsCount: group.publications.length,
            matchedBy: group.matchedBy,
            status: 'failed',
            failedMetrics: 1,
            errorDetails: journalErr?.message || 'Unexpected error processing journal'
          }).catch(() => {});

          await job.update({
            journalsProcessed: counters.journalsProcessed,
            failedCount: counters.failedCount,
            publicationsUnchanged: counters.publicationsUnchanged
          });
        }

        // Throttle politely between unique external journal API requests
        await sleep(this._hasCustomScopusMock() ? 0 : 200);
      }

      // Stage 7–9: Generate final summary
      const finalStatus =
        counters.failedCount > 0 || counters.verificationRequiredCount > 0
          ? 'completed_with_exceptions'
          : 'completed';

      await job.update({
        status: finalStatus,
        currentStage: finalStatus === 'completed'
          ? 'Completed successfully'
          : 'Completed with exceptions / verification items',
        completedAt: new Date(),
        errorSummary: counters.failedCount > 0
          ? `${counters.failedCount} journal(s) encountered lookup/API errors; existing DB values preserved.`
          : null,
        ...counters
      });

      if (this.AuditLog) {
        await this.AuditLog.create({
          userId: actorUser?.id || null,
          adminUserId: actorUser?.id || null,
          adminIdentity: actorUser?.email || actorUser?.name || 'system',
          userName: actorUser?.name || 'System Administrator',
          userRole: actorUser?.role || 'admin',
          action: 'PUBLICATION_METRICS_REFRESH_COMPLETED',
          module: 'publications',
          entity: 'PublicationMetricsRefreshJob',
          affectedRecordId: job.id,
          description: `Publication Metrics Refresh finished (${finalStatus}): ${counters.uniqueJournalsIdentified} journals, ${counters.publicationsUpdated} publications updated, ${counters.failedCount} failed.`,
          newValue: JSON.stringify(counters),
          result: 'Success'
        }).catch(() => {});
      }

      return job;
    } catch (err) {
      await job.update({
        status: 'failed',
        currentStage: 'Refresh failed',
        completedAt: new Date(),
        errorSummary: err?.message || 'Unexpected background failure',
        ...counters
      }).catch(() => {});
      return job;
    }
  }
}

const publicationMetricsRefreshService = new PublicationMetricsRefreshService();

module.exports = {
  PublicationMetricsRefreshService,
  publicationMetricsRefreshService,
  validateMetricsPayload,
  resolvePublicationYearMetric,
  ACTIVE_JOB_STATUSES
};
