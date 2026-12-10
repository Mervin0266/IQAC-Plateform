'use strict';

/**
 * NIRF Report Snapshot Versioning, Audited Overrides, Workflow State Machine & Artifact Storage
 * CHRIST (Deemed to be University) — IQAC Platform
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  NirfCycleConfig,
  NirfProgramIntake,
  NirfReportSnapshot,
  NirfReportOverride,
  NirfReportArtifact,
  NirfReportAuditLog
} = require('../models');
const { aggregateNirfSections } = require('./nirfAggregationService');
const { validateNirfSections } = require('./nirfValidationService');
const {
  formatNirfAmountInWords,
  formatNirfMedianSalaryDisplay,
  integerToIndianWords,
  buildCyclePeriodMapping,
  DEFAULT_ELIGIBILITY_RULES
} = require('./nirfPeriodResolver');
const {
  canUserApproveNirf,
  hasNirfConfigAdminAccess,
  normalizeNirfRole,
  resolveNirfCapabilities
} = require('../middleware/nirfAuth');

const NIRF_STORAGE_DIR = path.resolve(__dirname, '../uploads/private/nirf');

function ensureStorageDir() {
  if (!fs.existsSync(NIRF_STORAGE_DIR)) {
    fs.mkdirSync(NIRF_STORAGE_DIR, { recursive: true });
  }
}

function computeCanonicalChecksum(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function parseOverrideNumericOrNull(rawVal) {
  if (rawVal === null || rawVal === undefined) return null;
  const s = String(rawVal).trim();
  if (s === '' || s === '-' || s.toUpperCase() === 'NULL' || s.toUpperCase() === 'N/A') {
    return null;
  }
  const n = Number(s);
  if (Number.isNaN(n) || !Number.isFinite(n)) {
    throw new Error(`Invalid numeric override value "${rawVal}". Use a valid number or '-' for unavailable.`);
  }
  return Math.round(n);
}

const VALID_OVERRIDE_TARGETS = {
  sanctionedIntake: new Set(['yearValue']),
  studentStrength: new Set([
    'maleStudents', 'femaleStudents', 'totalStudents',
    'withinState', 'outsideState', 'outsideCountry',
    'economicallyBackward', 'sociallyChallenged',
    'reimbursementStateCentral', 'reimbursementInstitution',
    'reimbursementPrivate', 'reimbursementNone'
  ]),
  ugPlacement: new Set([
    'firstYearIntake', 'firstYearAdmitted', 'lateralEntryAdmitted',
    'graduatedMinTime', 'studentsPlaced', 'medianSalaryInr', 'higherStudiesSelected'
  ]),
  pgPlacement: new Set([
    'firstYearIntake', 'firstYearAdmitted',
    'graduatedMinTime', 'studentsPlaced', 'medianSalaryInr', 'higherStudiesSelected'
  ]),
  phdDetails: new Set(['fullTime', 'partTime', 'totalStudents', 'yearValue']),
  sponsoredResearch: new Set(['totalProjects', 'totalFundingAgencies', 'totalAmountReceivedInr']),
  consultancyProjects: new Set(['totalProjects', 'totalClientOrganizations', 'totalAmountReceivedInr']),
  facultyDetails: new Set(['numberOfFacultyEntered'])
};

/**
 * Applies active NirfReportOverride rows deterministically onto a clone of rawSections
 * so rawSections stays immutable and reproducible.
 */
function applyOverridesToSections(rawSections, activeOverrides = []) {
  const resolved = deepClone(rawSections);
  const overrideMap = {};

  activeOverrides.forEach((ov) => {
    if (!ov.isActive) return;
    const { sectionKey, rowKey, fieldKey, overrideValue } = ov;
    const parsedVal = parseOverrideNumericOrNull(overrideValue);
    overrideMap[`${sectionKey}|${rowKey}|${fieldKey}`] = {
      id: ov.id,
      originalValue: ov.originalValue,
      overrideValue: parsedVal === null ? '-' : String(parsedVal),
      reason: ov.reason,
      editedByName: ov.editedByName,
      editedAt: ov.editedAt
    };

    if (sectionKey === 'sanctionedIntake') {
      const row = (resolved.sanctionedIntake?.rows || []).find((r) => r.rowKey === rowKey);
      if (row && row.valuesByYear && Object.prototype.hasOwnProperty.call(row.valuesByYear, fieldKey)) {
        row.valuesByYear[fieldKey] = parsedVal;
      }
    } else if (sectionKey === 'studentStrength') {
      const row = (resolved.studentStrength?.rows || []).find((r) => r.rowKey === rowKey);
      if (row && VALID_OVERRIDE_TARGETS.studentStrength.has(fieldKey)) {
        row[fieldKey] = parsedVal;
      }
    } else if (sectionKey === 'ugPlacement' || sectionKey === 'pgPlacement') {
      const row = (resolved[sectionKey]?.rows || []).find((r) => r.rowKey === rowKey);
      if (row && VALID_OVERRIDE_TARGETS[sectionKey].has(fieldKey)) {
        row[fieldKey] = parsedVal;
        if (fieldKey === 'medianSalaryInr') {
          row.medianSalaryWords = parsedVal !== null ? integerToIndianWords(BigInt(parsedVal)) : '-';
          row.medianSalaryDisplay = formatNirfMedianSalaryDisplay(parsedVal);
        }
      }
    } else if (sectionKey === 'phdDetails') {
      if (rowKey === 'pursuing' && ['fullTime', 'partTime', 'totalStudents'].includes(fieldKey)) {
        resolved.phdDetails.pursuing[fieldKey] = parsedVal;
      } else {
        const row = (resolved.phdDetails?.graduatedRows || []).find((r) => r.rowKey === rowKey);
        if (row && row.valuesByYear && Object.prototype.hasOwnProperty.call(row.valuesByYear, fieldKey)) {
          row.valuesByYear[fieldKey] = parsedVal;
        }
      }
    } else if (sectionKey === 'sponsoredResearch' || sectionKey === 'consultancyProjects') {
      const col = resolved[sectionKey]?.byFinancialYear?.[rowKey];
      if (col && VALID_OVERRIDE_TARGETS[sectionKey].has(fieldKey)) {
        col[fieldKey] = parsedVal;
        if (fieldKey === 'totalAmountReceivedInr') {
          col.amountReceivedInWords = formatNirfAmountInWords(parsedVal);
        }
      }
    } else if (sectionKey === 'facultyDetails' && fieldKey === 'numberOfFacultyEntered') {
      resolved.facultyDetails.numberOfFacultyEntered = parsedVal;
    }
  });

  resolved._appliedOverrides = overrideMap;
  return resolved;
}

function readCellCurrentValue(sections, sectionKey, rowKey, fieldKey) {
  if (sectionKey === 'sanctionedIntake') {
    const row = (sections.sanctionedIntake?.rows || []).find((r) => r.rowKey === rowKey);
    if (!row || !Object.prototype.hasOwnProperty.call(row.valuesByYear || {}, fieldKey)) return { found: false };
    return { found: true, value: row.valuesByYear[fieldKey], label: `${row.programLabel} (${fieldKey})` };
  }
  if (sectionKey === 'studentStrength') {
    if (!VALID_OVERRIDE_TARGETS.studentStrength.has(fieldKey)) return { found: false };
    const row = (sections.studentStrength?.rows || []).find((r) => r.rowKey === rowKey);
    if (!row) return { found: false };
    return { found: true, value: row[fieldKey], label: `${row.programLabel} - ${fieldKey}` };
  }
  if (sectionKey === 'ugPlacement' || sectionKey === 'pgPlacement') {
    if (!VALID_OVERRIDE_TARGETS[sectionKey].has(fieldKey)) return { found: false };
    const row = (sections[sectionKey]?.rows || []).find((r) => r.rowKey === rowKey);
    if (!row) return { found: false };
    return { found: true, value: row[fieldKey], label: `${sections[sectionKey].title} [${rowKey}] - ${fieldKey}` };
  }
  if (sectionKey === 'phdDetails') {
    if (rowKey === 'pursuing' && ['fullTime', 'partTime', 'totalStudents'].includes(fieldKey)) {
      return { found: true, value: sections.phdDetails?.pursuing?.[fieldKey], label: `Ph.D Pursuing - ${fieldKey}` };
    }
    const row = (sections.phdDetails?.graduatedRows || []).find((r) => r.rowKey === rowKey);
    if (!row || !Object.prototype.hasOwnProperty.call(row.valuesByYear || {}, fieldKey)) return { found: false };
    return { found: true, value: row.valuesByYear[fieldKey], label: `Ph.D Graduated (${row.modeLabel}, ${fieldKey})` };
  }
  if (sectionKey === 'sponsoredResearch' || sectionKey === 'consultancyProjects') {
    if (!VALID_OVERRIDE_TARGETS[sectionKey].has(fieldKey)) return { found: false };
    const col = sections[sectionKey]?.byFinancialYear?.[rowKey];
    if (!col) return { found: false };
    return { found: true, value: col[fieldKey], label: `${sections[sectionKey].title} [FY ${rowKey}] - ${fieldKey}` };
  }
  if (sectionKey === 'facultyDetails' && rowKey === 'summary' && fieldKey === 'numberOfFacultyEntered') {
    return { found: true, value: sections.facultyDetails?.numberOfFacultyEntered, label: 'Faculty Details - Number of faculty members entered' };
  }
  return { found: false };
}

async function getCycleConfigs() {
  return NirfCycleConfig.findAll({
    where: { isActive: true },
    order: [['reportingYear', 'DESC']]
  });
}

async function getCycleConfigByYear(reportingYear) {
  const yearInt = parseInt(reportingYear, 10);
  if (!Number.isInteger(yearInt)) {
    throw new Error('Valid integer NIRF reportingYear is required.');
  }
  const cfg = await NirfCycleConfig.findOne({ where: { reportingYear: yearInt, isActive: true } });
  if (!cfg) {
    throw new Error(`No configured NIRF reporting cycle rules found for India Rankings '${yearInt}'. Add a cycle configuration first.`);
  }
  return cfg;
}

async function upsertCycleConfig({ reportingYear, eligibilityRules, homeState, reportingCutoffDate, frameworkCategory, user }) {
  const yearInt = parseInt(reportingYear, 10);
  const existing = await NirfCycleConfig.findOne({ where: { reportingYear: yearInt } });
  const mapping = buildCyclePeriodMapping(yearInt);

  if (existing) {
    const mergedRules = {
      ...(existing.eligibilityRules || DEFAULT_ELIGIBILITY_RULES),
      ...(eligibilityRules || {}),
      approvalPermissions: {
        ...(existing.eligibilityRules?.approvalPermissions || DEFAULT_ELIGIBILITY_RULES.approvalPermissions),
        ...(eligibilityRules?.approvalPermissions || {})
      }
    };
    await existing.update({
      homeState: homeState || existing.homeState,
      reportingCutoffDate: reportingCutoffDate || existing.reportingCutoffDate,
      frameworkCategory: frameworkCategory || existing.frameworkCategory,
      eligibilityRules: mergedRules,
      updatedBy: user.id
    });
    return existing;
  }

  const created = await NirfCycleConfig.create({
    reportingYear: yearInt,
    ruleVersion: mapping.ruleVersion,
    frameworkCategory: frameworkCategory || 'Engineering',
    instituteCode: 'IR-E-U-0217',
    instituteName: 'CHRIST (Deemed to be University)',
    baseAcademicYear: mapping.baseAcademicYear,
    reportingCutoffDate: reportingCutoffDate || mapping.reportingCutoffDate,
    homeState: homeState || 'Karnataka',
    periodMapping: mapping,
    eligibilityRules: {
      ...DEFAULT_ELIGIBILITY_RULES,
      facultyCutoffDate: mapping.facultyCutoffDate,
      ...(eligibilityRules || {})
    },
    isActive: true,
    notes: `Configured NIRF India Rankings '${yearInt}' cycle`,
    updatedBy: user.id
  });
  return created;
}

async function recordAudit({ snapshotId, action, fromStatus = null, toStatus = null, user, details = {} }) {
  return NirfReportAuditLog.create({
    snapshotId: snapshotId || null,
    action,
    fromStatus,
    toStatus,
    actorId: user?.id || null,
    actorName: user?.name || user?.username || user?.email || 'System',
    actorRole: normalizeNirfRole(user),
    details,
    createdAt: new Date()
  });
}

/**
 * Computes institutional NIRF data for a configured year and persists a new immutable snapshot version.
 */
async function createSnapshotVersion({ reportingYear, user, parentSnapshotId = null }) {
  const cycleConfig = await getCycleConfigByYear(reportingYear);
  const cyclePlain = cycleConfig.get({ plain: true });

  const latest = await NirfReportSnapshot.findOne({
    where: { reportingYear: cyclePlain.reportingYear },
    order: [['versionNumber', 'DESC']]
  });
  const versionNumber = latest ? latest.versionNumber + 1 : 1;
  const rand = crypto.randomBytes(4).toString('hex');
  const snapshotCode = `nirf_${cyclePlain.reportingYear}_v${versionNumber}_${rand}`;

  const { sections: rawSections, dataProvenance } = await aggregateNirfSections({ cycleConfig: cyclePlain });

  // Optionally carry over active overrides only if cloning a parent snapshot explicitly requested
  let inheritedOverrides = [];
  if (parentSnapshotId) {
    inheritedOverrides = await NirfReportOverride.findAll({
      where: { snapshotId: parentSnapshotId, isActive: true },
      raw: true
    });
  }

  const resolvedSections = applyOverridesToSections(rawSections, inheritedOverrides);
  const validationSummary = validateNirfSections({
    sections: resolvedSections,
    periodMapping: cyclePlain.periodMapping
  });

  const checksum = computeCanonicalChecksum({
    reportingYear: cyclePlain.reportingYear,
    ruleVersion: cyclePlain.ruleVersion,
    periodMapping: cyclePlain.periodMapping,
    resolvedSections
  });

  const created = await NirfReportSnapshot.create({
    snapshotCode,
    reportingYear: cyclePlain.reportingYear,
    versionNumber,
    ruleVersion: cyclePlain.ruleVersion,
    title: `India Rankings '${cyclePlain.reportingYear}' — ${cyclePlain.frameworkCategory} (v${versionNumber})`,
    status: 'Draft',
    periodMapping: cyclePlain.periodMapping,
    eligibilityRules: cyclePlain.eligibilityRules,
    rawSections,
    resolvedSections,
    validationSummary,
    dataProvenance,
    checksum,
    hasBlockingErrors: validationSummary.hasBlockingErrors,
    warningCount: validationSummary.summary.warningCount,
    parentSnapshotId: parentSnapshotId || null,
    isLocked: false,
    createdBy: user.id,
    createdByName: user.name || user.username || user.email,
    createdByRole: normalizeNirfRole(user)
  });

  if (inheritedOverrides.length > 0) {
    for (const ov of inheritedOverrides) {
      await NirfReportOverride.create({
        snapshotId: created.id,
        sectionKey: ov.sectionKey,
        rowKey: ov.rowKey,
        fieldKey: ov.fieldKey,
        cellLabel: ov.cellLabel,
        originalValue: ov.originalValue,
        overrideValue: ov.overrideValue,
        reason: `${ov.reason} (Cloned from parent snapshot)`,
        editedBy: user.id,
        editedByName: user.name || user.username || user.email,
        editedByRole: normalizeNirfRole(user),
        editedAt: new Date(),
        isActive: true
      });
    }
  }

  await recordAudit({
    snapshotId: created.id,
    action: 'CREATED',
    toStatus: 'Draft',
    user,
    details: {
      reportingYear: cyclePlain.reportingYear,
      versionNumber,
      checksum,
      inheritedOverridesCount: inheritedOverrides.length
    }
  });

  return getSnapshotDetail(created.id, user);
}

async function applySnapshotOverride({ snapshotId, sectionKey, rowKey, fieldKey, overrideValue, reason, user }) {
  const snapshot = await NirfReportSnapshot.findByPk(snapshotId);
  if (!snapshot) {
    const err = new Error('NIRF report snapshot not found.');
    err.status = 404;
    throw err;
  }
  if (snapshot.isLocked || !['Draft', 'Changes Required'].includes(snapshot.status)) {
    const err = new Error(`Snapshot "${snapshot.snapshotCode}" is "${snapshot.status}" and locked. Create a new snapshot version to modify overrides.`);
    err.status = 409;
    throw err;
  }
  if (!reason || String(reason).trim().length < 5) {
    const err = new Error('An audit reason (at least 5 characters) is required for report-level overrides.');
    err.status = 400;
    throw err;
  }

  const target = readCellCurrentValue(snapshot.rawSections, sectionKey, rowKey, fieldKey);
  if (!target.found) {
    const err = new Error(`Invalid override target: ${sectionKey}/${rowKey}/${fieldKey}`);
    err.status = 400;
    throw err;
  }

  let parsedNew;
  try {
    parsedNew = parseOverrideNumericOrNull(overrideValue);
  } catch (e) {
    e.status = 400;
    throw e;
  }

  // Deactivate any previous active override on same cell
  await NirfReportOverride.update(
    { isActive: false },
    { where: { snapshotId: snapshot.id, sectionKey, rowKey, fieldKey, isActive: true } }
  );

  const serializedOriginal = target.value === null || target.value === undefined ? '-' : String(target.value);
  const serializedOverride = parsedNew === null ? '-' : String(parsedNew);

  const overrideRow = await NirfReportOverride.create({
    snapshotId: snapshot.id,
    sectionKey,
    rowKey,
    fieldKey,
    cellLabel: target.label,
    originalValue: serializedOriginal,
    overrideValue: serializedOverride,
    reason: String(reason).trim(),
    editedBy: user.id,
    editedByName: user.name || user.username || user.email,
    editedByRole: normalizeNirfRole(user),
    editedAt: new Date(),
    isActive: true
  });

  const activeOverrides = await NirfReportOverride.findAll({
    where: { snapshotId: snapshot.id, isActive: true },
    order: [['editedAt', 'ASC']],
    raw: true
  });

  const resolvedSections = applyOverridesToSections(snapshot.rawSections, activeOverrides);
  const validationSummary = validateNirfSections({
    sections: resolvedSections,
    periodMapping: snapshot.periodMapping
  });
  const checksum = computeCanonicalChecksum({
    reportingYear: snapshot.reportingYear,
    ruleVersion: snapshot.ruleVersion,
    periodMapping: snapshot.periodMapping,
    resolvedSections
  });

  await snapshot.update({
    resolvedSections,
    validationSummary,
    checksum,
    hasBlockingErrors: validationSummary.hasBlockingErrors,
    warningCount: validationSummary.summary.warningCount
  });

  await recordAudit({
    snapshotId: snapshot.id,
    action: 'OVERRIDDEN',
    fromStatus: snapshot.status,
    toStatus: snapshot.status,
    user,
    details: {
      overrideId: overrideRow.id,
      sectionKey,
      rowKey,
      fieldKey,
      originalValue: serializedOriginal,
      overrideValue: serializedOverride,
      reason: String(reason).trim(),
      newChecksum: checksum
    }
  });

  return getSnapshotDetail(snapshot.id, user);
}

const ALLOWED_TRANSITIONS = {
  Draft: ['Under Review', 'Archived'],
  'Under Review': ['Changes Required', 'Approved', 'Archived'],
  'Changes Required': ['Under Review', 'Approved', 'Archived'],
  Approved: ['Finalised', 'Changes Required', 'Archived'],
  Finalised: ['Archived'],
  Archived: []
};

async function transitionSnapshotWorkflow({ snapshotId, targetStatus, comments = '', user }) {
  const snapshot = await NirfReportSnapshot.findByPk(snapshotId);
  if (!snapshot) {
    const err = new Error('NIRF report snapshot not found.');
    err.status = 404;
    throw err;
  }

  const fromStatus = snapshot.status;
  const allowedNext = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowedNext.includes(targetStatus)) {
    const err = new Error(`Invalid NIRF workflow transition from "${fromStatus}" to "${targetStatus}".`);
    err.status = 400;
    throw err;
  }

  const cycleConfig = await NirfCycleConfig.findOne({ where: { reportingYear: snapshot.reportingYear } });
  const capabilities = resolveNirfCapabilities(user, cycleConfig ? cycleConfig.get({ plain: true }) : { eligibilityRules: snapshot.eligibilityRules });

  if (targetStatus === 'Changes Required' && !capabilities.canRequestChanges) {
    const err = new Error('Access denied. Insufficient permissions to request changes.');
    err.status = 403;
    throw err;
  }
  if (targetStatus === 'Approved' && !capabilities.canApprove) {
    const err = new Error('Access denied. Your role does not have configured NIRF final approval permission.');
    err.status = 403;
    throw err;
  }
  if (targetStatus === 'Finalised' && !capabilities.canFinalise) {
    const err = new Error('Access denied. Your role does not have configured NIRF finalisation permission.');
    err.status = 403;
    throw err;
  }
  if (targetStatus === 'Archived' && !capabilities.canArchive) {
    const err = new Error('Access denied. Insufficient permissions to archive this report.');
    err.status = 403;
    throw err;
  }

  if ((targetStatus === 'Approved' || targetStatus === 'Finalised') && snapshot.hasBlockingErrors) {
    const err = new Error('Cannot approve or finalise a NIRF report snapshot with blocking validation errors. Resolve blocking errors via data fix or audited overrides first.');
    err.status = 409;
    throw err;
  }

  const now = new Date();
  const actorName = user.name || user.username || user.email;
  const updatePatch = { status: targetStatus };

  if (targetStatus === 'Under Review') {
    updatePatch.submittedAt = now;
    updatePatch.submittedBy = user.id;
    updatePatch.submittedByName = actorName;
    updatePatch.isLocked = true;
  } else if (targetStatus === 'Changes Required') {
    updatePatch.reviewedAt = now;
    updatePatch.reviewedBy = user.id;
    updatePatch.reviewedByName = actorName;
    updatePatch.reviewComments = comments || 'Changes requested during review';
    updatePatch.isLocked = false;
  } else if (targetStatus === 'Approved') {
    updatePatch.approvedAt = now;
    updatePatch.approvedBy = user.id;
    updatePatch.approvedByName = actorName;
    if (comments) updatePatch.reviewComments = comments;
    updatePatch.isLocked = true;
  } else if (targetStatus === 'Finalised') {
    updatePatch.finalisedAt = now;
    updatePatch.finalisedBy = user.id;
    updatePatch.finalisedByName = actorName;
    updatePatch.isLocked = true;
  } else if (targetStatus === 'Archived') {
    updatePatch.archivedAt = now;
    updatePatch.archivedBy = user.id;
    updatePatch.archivedByName = actorName;
    updatePatch.isLocked = true;
  }

  await snapshot.update(updatePatch);
  await recordAudit({
    snapshotId: snapshot.id,
    action: `STATUS_${targetStatus.toUpperCase().replace(/\s+/g, '_')}`,
    fromStatus,
    toStatus: targetStatus,
    user,
    details: { comments: comments || null }
  });

  return getSnapshotDetail(snapshot.id, user);
}

async function saveGeneratedArtifact({ snapshot, format, buffer, mimeType, fileName, user, batchId = null }) {
  ensureStorageDir();
  const safeBase = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueDiskName = `${snapshot.snapshotCode}_${Date.now()}_${safeBase}`;
  const fullPath = path.join(NIRF_STORAGE_DIR, uniqueDiskName);
  fs.writeFileSync(fullPath, buffer);

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const artifact = await NirfReportArtifact.create({
    snapshotId: snapshot.id,
    format,
    fileName: safeBase,
    mimeType,
    fileSize: buffer.length,
    sha256,
    storagePath: fullPath,
    generatedBy: user.id,
    generatedByName: user.name || user.username || user.email,
    generatedByRole: normalizeNirfRole(user),
    generatedAt: new Date(),
    batchId
  });

  await recordAudit({
    snapshotId: snapshot.id,
    action: 'GENERATED_FILE',
    fromStatus: snapshot.status,
    toStatus: snapshot.status,
    user,
    details: { artifactId: artifact.id, format, fileName: safeBase, fileSize: buffer.length, sha256, batchId }
  });

  return artifact;
}

async function getSnapshotDetail(snapshotId, user) {
  const snapshot = await NirfReportSnapshot.findByPk(snapshotId, {
    include: [
      { model: NirfReportOverride, as: 'overrides', order: [['editedAt', 'DESC']] },
      {
        model: NirfReportArtifact,
        as: 'artifacts',
        attributes: ['id', 'format', 'fileName', 'mimeType', 'fileSize', 'sha256', 'generatedByName', 'generatedByRole', 'generatedAt', 'batchId'],
        order: [['generatedAt', 'DESC']]
      },
      { model: NirfReportAuditLog, as: 'auditLogs', order: [['createdAt', 'DESC']] }
    ]
  });
  if (!snapshot) return null;

  const plain = snapshot.get({ plain: true });
  const cycleConfig = await NirfCycleConfig.findOne({ where: { reportingYear: plain.reportingYear } });
  plain.capabilities = resolveNirfCapabilities(user, cycleConfig ? cycleConfig.get({ plain: true }) : { eligibilityRules: plain.eligibilityRules });
  return plain;
}

async function listSnapshotVersions(reportingYear = null) {
  const where = reportingYear ? { reportingYear: parseInt(reportingYear, 10) } : {};
  return NirfReportSnapshot.findAll({
    where,
    attributes: [
      'id', 'snapshotCode', 'reportingYear', 'versionNumber', 'ruleVersion', 'title',
      'status', 'checksum', 'hasBlockingErrors', 'warningCount', 'isLocked',
      'createdByName', 'createdByRole', 'submittedAt', 'approvedAt', 'approvedByName',
      'finalisedAt', 'finalisedByName', 'createdAt', 'updatedAt'
    ],
    include: [
      {
        model: NirfReportArtifact,
        as: 'artifacts',
        attributes: ['id', 'format', 'fileName', 'fileSize', 'generatedAt', 'generatedByName', 'batchId'],
        order: [['generatedAt', 'DESC']]
      }
    ],
    order: [['reportingYear', 'DESC'], ['versionNumber', 'DESC']]
  });
}

module.exports = {
  NIRF_STORAGE_DIR,
  getCycleConfigs,
  getCycleConfigByYear,
  upsertCycleConfig,
  createSnapshotVersion,
  applySnapshotOverride,
  applyOverridesToSections,
  transitionSnapshotWorkflow,
  saveGeneratedArtifact,
  getSnapshotDetail,
  listSnapshotVersions,
  recordAudit,
  parseOverrideNumericOrNull
};
