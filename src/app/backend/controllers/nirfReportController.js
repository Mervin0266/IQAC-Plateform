'use strict';

/**
 * NIRF Report Generation Engine Controller
 * CHRIST (Deemed to be University) — IQAC Platform
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  NirfProgramIntake,
  NirfReportArtifact
} = require('../models');
const {
  NIRF_STORAGE_DIR,
  getCycleConfigs,
  getCycleConfigByYear,
  upsertCycleConfig,
  createSnapshotVersion,
  applySnapshotOverride,
  transitionSnapshotWorkflow,
  saveGeneratedArtifact,
  getSnapshotDetail,
  listSnapshotVersions,
  recordAudit
} = require('../services/nirfWorkflowService');
const { resolveNirfCapabilities } = require('../middleware/nirfAuth');
const { buildNirfPdf } = require('../utils/nirfPdfBuilder');
const { buildNirfExcel } = require('../utils/nirfExcelBuilder');
const { buildNirfWord } = require('../utils/nirfWordBuilder');

const MIME_MAP = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

exports.getConfig = async (req, res) => {
  try {
    const configs = await getCycleConfigs();
    const snapshots = await listSnapshotVersions();
    const latestByYear = {};
    snapshots.forEach((s) => {
      if (!latestByYear[s.reportingYear]) {
        latestByYear[s.reportingYear] = s;
      }
    });

    const primaryConfig = configs[0] ? configs[0].get({ plain: true }) : null;
    const capabilities = resolveNirfCapabilities(req.user, primaryConfig);

    return res.status(200).json({
      success: true,
      data: {
        cycles: configs.map((c) => {
          const plain = c.get({ plain: true });
          return {
            ...plain,
            capabilities: resolveNirfCapabilities(req.user, plain),
            latestSnapshot: latestByYear[plain.reportingYear] || null
          };
        }),
        capabilities,
        scope: 'Institution-wide'
      }
    });
  } catch (err) {
    console.error('[NIRF] getConfig error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.updateCycleConfig = async (req, res) => {
  try {
    const { year } = req.params;
    const { homeState, reportingCutoffDate, frameworkCategory, eligibilityRules } = req.body || {};
    const updated = await upsertCycleConfig({
      reportingYear: year,
      homeState,
      reportingCutoffDate,
      frameworkCategory,
      eligibilityRules,
      user: req.user
    });

    await recordAudit({
      snapshotId: null,
      action: 'CONFIG_UPDATED',
      user: req.user,
      details: {
        reportingYear: updated.reportingYear,
        homeState: updated.homeState,
        reportingCutoffDate: updated.reportingCutoffDate,
        eligibilityRules: updated.eligibilityRules
      }
    });

    const plain = updated.get({ plain: true });
    return res.status(200).json({
      success: true,
      data: {
        ...plain,
        capabilities: resolveNirfCapabilities(req.user, plain)
      }
    });
  } catch (err) {
    console.error('[NIRF] updateCycleConfig error:', err);
    return res.status(err.status || 400).json({ success: false, message: err.message });
  }
};

exports.getIntakes = async (req, res) => {
  try {
    const rows = await NirfProgramIntake.findAll({
      order: [['programCategory', 'ASC'], ['academicYear', 'DESC']]
    });
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.upsertIntake = async (req, res) => {
  try {
    const { programCategory, academicYear, courseCode = '', department = '', sanctionedIntake, sourceNote } = req.body || {};
    if (!['UG_4', 'PG_2'].includes(programCategory)) {
      return res.status(400).json({ success: false, message: 'programCategory must be UG_4 or PG_2.' });
    }
    if (!academicYear) {
      return res.status(400).json({ success: false, message: 'academicYear is required.' });
    }
    const parsedIntake = sanctionedIntake === null || sanctionedIntake === undefined || sanctionedIntake === ''
      ? null
      : parseInt(sanctionedIntake, 10);
    if (parsedIntake !== null && (Number.isNaN(parsedIntake) || parsedIntake < 0)) {
      return res.status(400).json({ success: false, message: 'sanctionedIntake must be a non-negative integer or null.' });
    }

    const [row, created] = await NirfProgramIntake.findOrCreate({
      where: { programCategory, academicYear: String(academicYear).trim(), courseCode: String(courseCode).trim(), department: String(department).trim() },
      defaults: { sanctionedIntake: parsedIntake, sourceNote: sourceNote || null, updatedBy: req.user.id }
    });
    if (!created) {
      await row.update({ sanctionedIntake: parsedIntake, sourceNote: sourceNote || row.sourceNote, updatedBy: req.user.id });
    }
    return res.status(200).json({ success: true, data: row });
  } catch (err) {
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.listSnapshots = async (req, res) => {
  try {
    const reportingYear = req.query.reportingYear || null;
    const snapshots = await listSnapshotVersions(reportingYear);
    return res.status(200).json({ success: true, data: snapshots });
  } catch (err) {
    console.error('[NIRF] listSnapshots error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.createSnapshot = async (req, res) => {
  try {
    const { reportingYear, parentSnapshotId = null } = req.body || {};
    if (!reportingYear) {
      return res.status(400).json({ success: false, message: 'reportingYear is required.' });
    }
    const detail = await createSnapshotVersion({ reportingYear, user: req.user, parentSnapshotId });
    return res.status(201).json({ success: true, data: detail });
  } catch (err) {
    console.error('[NIRF] createSnapshot error:', err);
    return res.status(err.status || 400).json({ success: false, message: err.message });
  }
};

exports.getSnapshot = async (req, res) => {
  try {
    const detail = await getSnapshotDetail(req.params.snapshotId, req.user);
    if (!detail) {
      return res.status(404).json({ success: false, message: 'NIRF snapshot not found.' });
    }
    return res.status(200).json({ success: true, data: detail });
  } catch (err) {
    console.error('[NIRF] getSnapshot error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.applyOverride = async (req, res) => {
  try {
    const { sectionKey, rowKey, fieldKey, overrideValue, reason } = req.body || {};
    if (!sectionKey || !rowKey || !fieldKey) {
      return res.status(400).json({ success: false, message: 'sectionKey, rowKey, and fieldKey are required.' });
    }
    const updated = await applySnapshotOverride({
      snapshotId: req.params.snapshotId,
      sectionKey,
      rowKey,
      fieldKey,
      overrideValue,
      reason,
      user: req.user
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (err) {
    console.error('[NIRF] applyOverride error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.transitionWorkflow = async (req, res) => {
  try {
    const { targetStatus, comments } = req.body || {};
    if (!targetStatus) {
      return res.status(400).json({ success: false, message: 'targetStatus is required.' });
    }
    const updated = await transitionSnapshotWorkflow({
      snapshotId: req.params.snapshotId,
      targetStatus,
      comments,
      user: req.user
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (err) {
    console.error('[NIRF] transitionWorkflow error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.generateDocuments = async (req, res) => {
  try {
    const { mode = 'all' } = req.body || {};
    const snapshot = await getSnapshotDetail(req.params.snapshotId, req.user);
    if (!snapshot) {
      return res.status(404).json({ success: false, message: 'NIRF snapshot not found.' });
    }

    const normMode = String(mode).trim().toLowerCase();
    const formats = normMode === 'all'
      ? ['pdf', 'xlsx', 'docx']
      : (MIME_MAP[normMode] ? [normMode] : null);

    if (!formats) {
      return res.status(400).json({ success: false, message: 'Invalid format mode. Expected all, pdf, xlsx, or docx.' });
    }

    const batchId = normMode === 'all' ? `batch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}` : null;
    const baseName = `CHRIST_NIRF_${snapshot.reportingYear}_v${snapshot.versionNumber}_${snapshot.snapshotCode}`;

    const generatedArtifacts = [];
    for (const fmt of formats) {
      let buffer;
      if (fmt === 'pdf') buffer = buildNirfPdf(snapshot);
      else if (fmt === 'xlsx') buffer = await buildNirfExcel(snapshot);
      else if (fmt === 'docx') buffer = await buildNirfWord(snapshot);

      const artifact = await saveGeneratedArtifact({
        snapshot,
        format: fmt,
        buffer,
        mimeType: MIME_MAP[fmt],
        fileName: `${baseName}.${fmt}`,
        user: req.user,
        batchId
      });

      generatedArtifacts.push({
        id: artifact.id,
        format: artifact.format,
        fileName: artifact.fileName,
        mimeType: artifact.mimeType,
        fileSize: artifact.fileSize,
        sha256: artifact.sha256,
        generatedAt: artifact.generatedAt,
        generatedByName: artifact.generatedByName,
        batchId: artifact.batchId,
        downloadUrl: `/api/nirf-reports/artifacts/${artifact.id}/download`
      });
    }

    if (normMode === 'all') {
      await recordAudit({
        snapshotId: snapshot.id,
        action: 'GENERATED_ALL',
        fromStatus: snapshot.status,
        toStatus: snapshot.status,
        user: req.user,
        details: { batchId, formats, artifactIds: generatedArtifacts.map((a) => a.id) }
      });
    }

    const updatedSnapshot = await getSnapshotDetail(snapshot.id, req.user);

    return res.status(200).json({
      success: true,
      data: {
        batchId,
        artifacts: generatedArtifacts,
        snapshot: updatedSnapshot
      }
    });
  } catch (err) {
    console.error('[NIRF] generateDocuments error:', err);
    return res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

exports.downloadArtifact = async (req, res) => {
  try {
    const artifact = await NirfReportArtifact.findByPk(req.params.artifactId);
    if (!artifact) {
      return res.status(404).json({ success: false, message: 'NIRF report artifact not found.' });
    }

    const resolvedStorageRoot = path.resolve(NIRF_STORAGE_DIR);
    const resolvedFilePath = path.resolve(artifact.storagePath);
    if (!resolvedFilePath.startsWith(resolvedStorageRoot + path.sep) && resolvedFilePath !== resolvedStorageRoot) {
      return res.status(403).json({ success: false, message: 'Forbidden artifact path.' });
    }
    if (!fs.existsSync(resolvedFilePath)) {
      return res.status(404).json({ success: false, message: 'Artifact file is no longer present in private storage.' });
    }

    const fileBuffer = fs.readFileSync(resolvedFilePath);
    const actualHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    if (artifact.sha256 && actualHash !== artifact.sha256) {
      return res.status(500).json({ success: false, message: 'Artifact checksum integrity verification failed.' });
    }

    await recordAudit({
      snapshotId: artifact.snapshotId,
      action: 'DOWNLOADED',
      user: req.user,
      details: { artifactId: artifact.id, format: artifact.format, fileName: artifact.fileName }
    });

    res.setHeader('Content-Type', artifact.mimeType || MIME_MAP[artifact.format] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${artifact.fileName}"`);
    res.setHeader('Content-Length', String(fileBuffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    return res.status(200).send(fileBuffer);
  } catch (err) {
    console.error('[NIRF] downloadArtifact error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
