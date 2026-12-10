'use strict';

/**
 * NIRF Report Generation Engine Routes
 * Prefix: /api/nirf-reports
 *
 * Protected by strict backend authentication & role-based access control:
 * Allowed roles: Admin (`admin` / `system_admin`), IQAC Administrators (`iqac_admin`),
 * Higher Authorities (`authority`).
 * Final approval & config admin mutations are additionally gated per endpoint.
 */

const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requireNirfAccess, requireNirfConfigAdmin } = require('../middleware/nirfAuth');
const ctrl = require('../controllers/nirfReportController');

// Enforce authentication and NIRF role eligibility across EVERY endpoint
router.use(auth);
router.use(requireNirfAccess);

// Configuration & Reporting-Period Mapping
router.get('/config', ctrl.getConfig);
router.put('/config/:year', requireNirfConfigAdmin, ctrl.updateCycleConfig);

// Optional Sanctioned Intake Master Maintenance
router.get('/intakes', ctrl.getIntakes);
router.post('/intakes', requireNirfConfigAdmin, ctrl.upsertIntake);

// Snapshot Generation, Versioning & Preview
router.get('/snapshots', ctrl.listSnapshots);
router.post('/snapshots', ctrl.createSnapshot);
router.get('/snapshots/:snapshotId', ctrl.getSnapshot);

// Audited Report-Level Overrides (never mutates underlying IQAC records)
router.post('/snapshots/:snapshotId/overrides', ctrl.applyOverride);

// Multi-stage Workflow Transitions (Draft -> Under Review -> Changes Required / Approved -> Finalised -> Archived)
router.post('/snapshots/:snapshotId/workflow', ctrl.transitionWorkflow);

// Document Generation (Generate All + Individual PDF/XLSX/DOCX from same validated snapshot)
router.post('/snapshots/:snapshotId/generate', ctrl.generateDocuments);

// Permission-Checked Secure File Download
router.get('/artifacts/:artifactId/download', ctrl.downloadArtifact);

module.exports = router;
