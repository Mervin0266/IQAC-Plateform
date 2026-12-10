'use strict';

/**
 * Migration: NIRF Report Generation Engine Tables
 *
 * Additive, backward-compatible migration establishing:
 * - nirf_cycle_configs: Versioned NIRF reporting-year period mappings & configurable eligibility/approval rules
 * - nirf_program_intakes: Optional sanctioned/approved intake records per program category & academic year
 * - nirf_report_snapshots: Immutable point-in-time validated NIRF 9-section snapshots & workflow states
 * - nirf_report_overrides: Audited report-level overrides (never mutates underlying IQAC records)
 * - nirf_report_artifacts: Persisted generated PDF, XLSX, and DOCX files linked to snapshots
 * - nirf_report_audit_logs: Immutable audit trail of generation, overrides, downloads, and approvals
 */

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "nirf_cycle_configs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "reportingYear" INTEGER NOT NULL UNIQUE,
        "ruleVersion" VARCHAR(40) NOT NULL DEFAULT 'NIRF-ENG-v1',
        "frameworkCategory" VARCHAR(50) NOT NULL DEFAULT 'Engineering',
        "instituteCode" VARCHAR(40) NOT NULL DEFAULT 'IR-E-U-0217',
        "instituteName" VARCHAR(255) NOT NULL DEFAULT 'CHRIST (Deemed to be University)',
        "baseAcademicYear" VARCHAR(20) NOT NULL,
        "reportingCutoffDate" DATE,
        "homeState" VARCHAR(100) NOT NULL DEFAULT 'Karnataka',
        "periodMapping" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "eligibilityRules" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "notes" TEXT,
        "updatedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "idx_nirf_cycle_configs_year"
      ON "nirf_cycle_configs" ("reportingYear" DESC);

      CREATE TABLE IF NOT EXISTS "nirf_program_intakes" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "programCategory" VARCHAR(30) NOT NULL,
        "academicYear" VARCHAR(20) NOT NULL,
        "courseCode" VARCHAR(64) NOT NULL DEFAULT '',
        "department" VARCHAR(255) NOT NULL DEFAULT '',
        "sanctionedIntake" INTEGER,
        "sourceNote" TEXT,
        "updatedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_nirf_program_intakes_category"
          CHECK ("programCategory" IN ('UG_4', 'PG_2'))
      );

      CREATE UNIQUE INDEX IF NOT EXISTS "uq_nirf_program_intakes_scope"
      ON "nirf_program_intakes" ("programCategory", "academicYear", "courseCode", "department");

      CREATE TABLE IF NOT EXISTS "nirf_report_snapshots" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "snapshotCode" VARCHAR(100) NOT NULL UNIQUE,
        "reportingYear" INTEGER NOT NULL,
        "versionNumber" INTEGER NOT NULL DEFAULT 1,
        "ruleVersion" VARCHAR(40) NOT NULL DEFAULT 'NIRF-ENG-v1',
        "title" VARCHAR(255) NOT NULL,
        "status" VARCHAR(40) NOT NULL DEFAULT 'Draft',
        "periodMapping" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "eligibilityRules" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "rawSections" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "resolvedSections" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "validationSummary" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "dataProvenance" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "checksum" VARCHAR(64) NOT NULL,
        "hasBlockingErrors" BOOLEAN NOT NULL DEFAULT false,
        "warningCount" INTEGER NOT NULL DEFAULT 0,
        "parentSnapshotId" UUID REFERENCES "nirf_report_snapshots"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "isLocked" BOOLEAN NOT NULL DEFAULT false,
        "createdBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "createdByName" VARCHAR(255),
        "createdByRole" VARCHAR(64),
        "submittedAt" TIMESTAMPTZ,
        "submittedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "submittedByName" VARCHAR(255),
        "reviewedAt" TIMESTAMPTZ,
        "reviewedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "reviewedByName" VARCHAR(255),
        "reviewComments" TEXT,
        "approvedAt" TIMESTAMPTZ,
        "approvedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "approvedByName" VARCHAR(255),
        "finalisedAt" TIMESTAMPTZ,
        "finalisedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "finalisedByName" VARCHAR(255),
        "archivedAt" TIMESTAMPTZ,
        "archivedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "archivedByName" VARCHAR(255),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_nirf_report_snapshots_status"
          CHECK ("status" IN ('Draft', 'Under Review', 'Changes Required', 'Approved', 'Finalised', 'Archived'))
      );

      CREATE INDEX IF NOT EXISTS "idx_nirf_snapshots_year_ver"
      ON "nirf_report_snapshots" ("reportingYear" DESC, "versionNumber" DESC);

      CREATE INDEX IF NOT EXISTS "idx_nirf_snapshots_status"
      ON "nirf_report_snapshots" ("status");

      CREATE TABLE IF NOT EXISTS "nirf_report_overrides" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "snapshotId" UUID NOT NULL REFERENCES "nirf_report_snapshots"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "sectionKey" VARCHAR(60) NOT NULL,
        "rowKey" VARCHAR(120) NOT NULL,
        "fieldKey" VARCHAR(120) NOT NULL,
        "cellLabel" VARCHAR(255),
        "originalValue" TEXT,
        "overrideValue" TEXT,
        "reason" TEXT NOT NULL,
        "editedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "editedByName" VARCHAR(255),
        "editedByRole" VARCHAR(64),
        "editedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "idx_nirf_overrides_snapshot"
      ON "nirf_report_overrides" ("snapshotId", "isActive");

      CREATE TABLE IF NOT EXISTS "nirf_report_artifacts" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "snapshotId" UUID NOT NULL REFERENCES "nirf_report_snapshots"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "format" VARCHAR(16) NOT NULL,
        "fileName" VARCHAR(255) NOT NULL,
        "mimeType" VARCHAR(150) NOT NULL,
        "fileSize" INTEGER NOT NULL DEFAULT 0,
        "sha256" VARCHAR(64) NOT NULL,
        "storagePath" TEXT NOT NULL,
        "generatedBy" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "generatedByName" VARCHAR(255),
        "generatedByRole" VARCHAR(64),
        "generatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "batchId" VARCHAR(100),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_nirf_artifacts_format"
          CHECK ("format" IN ('pdf', 'xlsx', 'docx'))
      );

      CREATE INDEX IF NOT EXISTS "idx_nirf_artifacts_snapshot"
      ON "nirf_report_artifacts" ("snapshotId", "generatedAt" DESC);

      CREATE TABLE IF NOT EXISTS "nirf_report_audit_logs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "snapshotId" UUID REFERENCES "nirf_report_snapshots"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "action" VARCHAR(80) NOT NULL,
        "fromStatus" VARCHAR(40),
        "toStatus" VARCHAR(40),
        "actorId" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "actorName" VARCHAR(255),
        "actorRole" VARCHAR(64),
        "details" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "idx_nirf_audit_logs_snapshot"
      ON "nirf_report_audit_logs" ("snapshotId", "createdAt" DESC);
    `);

    // Seed initial versioned reporting cycle mappings for India Rankings 2025, 2026, and 2027
    const { buildCyclePeriodMapping, DEFAULT_ELIGIBILITY_RULES } = require('../services/nirfPeriodResolver');
    for (const year of [2025, 2026, 2027]) {
      const mapping = buildCyclePeriodMapping(year);
      const rules = {
        ...DEFAULT_ELIGIBILITY_RULES,
        facultyCutoffDate: `${year - 1}-05-31`
      };
      await queryInterface.sequelize.query(
        `
        INSERT INTO "nirf_cycle_configs" (
          "reportingYear", "ruleVersion", "frameworkCategory", "instituteCode", "instituteName",
          "baseAcademicYear", "reportingCutoffDate", "homeState", "periodMapping", "eligibilityRules",
          "isActive", "notes"
        ) VALUES (
          :reportingYear, :ruleVersion, 'Engineering', 'IR-E-U-0217', 'CHRIST (Deemed to be University)',
          :baseAcademicYear, :reportingCutoffDate, 'Karnataka', CAST(:periodMapping AS jsonb), CAST(:eligibilityRules AS jsonb),
          true, :notes
        )
        ON CONFLICT ("reportingYear") DO NOTHING;
        `,
        {
          replacements: {
            reportingYear: year,
            ruleVersion: mapping.ruleVersion,
            baseAcademicYear: mapping.baseAcademicYear,
            reportingCutoffDate: `${year - 1}-05-31`,
            periodMapping: JSON.stringify(mapping),
            eligibilityRules: JSON.stringify(rules),
            notes: `Auto-configured NIRF India Rankings '${year}' cycle (Base AY ${mapping.baseAcademicYear})`
          }
        }
      );
    }
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS "nirf_report_audit_logs" CASCADE;
      DROP TABLE IF EXISTS "nirf_report_artifacts" CASCADE;
      DROP TABLE IF EXISTS "nirf_report_overrides" CASCADE;
      DROP TABLE IF EXISTS "nirf_report_snapshots" CASCADE;
      DROP TABLE IF EXISTS "nirf_program_intakes" CASCADE;
      DROP TABLE IF EXISTS "nirf_cycle_configs" CASCADE;
    `);
  }
};
