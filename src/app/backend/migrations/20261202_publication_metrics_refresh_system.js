'use strict';

/**
 * Migration: Publication Metrics Refresh System Tables & Additive Publication Columns
 * - journal_masters: normalized unique journal registry with ISSN/eISSN/Scopus Source ID & verification state
 * - journal_metrics_history: historical year-wise, metric-wise, source-wise, category-wise metrics & quartiles
 * - publication_metrics_refresh_jobs: persistent background refresh job state & counters
 * - publication_metrics_refresh_details: per-journal refresh results & previous/new diffs
 * - journal_metric_audit_logs: immutable audit history of metric changes
 * - additive columns on publications: journal_master_id, last_metrics_refresh_at, metrics_verification_status
 */

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "journal_masters" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "scopus_source_id" VARCHAR(50),
        "journal_title" TEXT NOT NULL,
        "normalized_title" TEXT NOT NULL,
        "print_issn" VARCHAR(20),
        "e_issn" VARCHAR(20),
        "normalized_issn" VARCHAR(20),
        "alternate_issns" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "publisher" TEXT,
        "source_type" VARCHAR(50) DEFAULT 'Journal',
        "scopus_url" TEXT,
        "verification_status" VARCHAR(32) NOT NULL DEFAULT 'verified',
        "ambiguity_candidates" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "scopus_source_row_id" UUID REFERENCES "scopus_sources"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "last_verified_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_journal_masters_ver_status"
          CHECK ("verification_status" IN ('verified', 'ambiguous', 'not_indexed', 'pending_verification', 'source_unavailable'))
      );

      CREATE UNIQUE INDEX IF NOT EXISTS "uq_journal_masters_scopus_source_id"
      ON "journal_masters" ("scopus_source_id")
      WHERE "scopus_source_id" IS NOT NULL;

      CREATE INDEX IF NOT EXISTS "idx_journal_masters_norm_issn"
      ON "journal_masters" ("normalized_issn");

      CREATE INDEX IF NOT EXISTS "idx_journal_masters_e_issn"
      ON "journal_masters" ("e_issn");

      CREATE INDEX IF NOT EXISTS "idx_journal_masters_norm_title"
      ON "journal_masters" ("normalized_title");

      CREATE TABLE IF NOT EXISTS "publication_metrics_refresh_jobs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "initiated_by" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "initiated_by_name" VARCHAR(200),
        "initiated_by_email" VARCHAR(255),
        "trigger_type" VARCHAR(32) NOT NULL DEFAULT 'manual',
        "status" VARCHAR(32) NOT NULL DEFAULT 'pending',
        "current_stage" VARCHAR(100) NOT NULL DEFAULT 'Initializing',
        "total_publications_examined" INTEGER NOT NULL DEFAULT 0,
        "eligible_publications_count" INTEGER NOT NULL DEFAULT 0,
        "non_eligible_skipped_count" INTEGER NOT NULL DEFAULT 0,
        "unique_journals_identified" INTEGER NOT NULL DEFAULT 0,
        "journals_processed" INTEGER NOT NULL DEFAULT 0,
        "publications_updated" INTEGER NOT NULL DEFAULT 0,
        "publications_unchanged" INTEGER NOT NULL DEFAULT 0,
        "metrics_inserted" INTEGER NOT NULL DEFAULT 0,
        "metrics_updated" INTEGER NOT NULL DEFAULT 0,
        "metrics_unchanged" INTEGER NOT NULL DEFAULT 0,
        "historical_records_preserved" INTEGER NOT NULL DEFAULT 0,
        "verification_required_count" INTEGER NOT NULL DEFAULT 0,
        "failed_count" INTEGER NOT NULL DEFAULT 0,
        "error_summary" TEXT,
        "cancel_requested" BOOLEAN NOT NULL DEFAULT false,
        "started_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "completed_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_pub_refresh_jobs_status"
          CHECK ("status" IN (
            'pending', 'initializing', 'scanning_publications', 'identifying_journals',
            'fetching_metrics', 'validating_responses', 'updating_database', 'generating_summary',
            'completed', 'completed_with_exceptions', 'failed', 'cancelled'
          ))
      );

      CREATE INDEX IF NOT EXISTS "idx_pub_refresh_jobs_started_at"
      ON "publication_metrics_refresh_jobs" ("started_at" DESC);

      CREATE INDEX IF NOT EXISTS "idx_pub_refresh_jobs_status"
      ON "publication_metrics_refresh_jobs" ("status");

      CREATE TABLE IF NOT EXISTS "journal_metrics_history" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "journal_id" UUID NOT NULL REFERENCES "journal_masters"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "metric_name" VARCHAR(64) NOT NULL,
        "metric_value" NUMERIC(14, 4),
        "metric_unit" VARCHAR(32) NOT NULL DEFAULT 'score',
        "metric_year" INTEGER NOT NULL,
        "subject_category" VARCHAR(255) NOT NULL DEFAULT 'All Subjects',
        "subject_code" VARCHAR(32),
        "quartile" VARCHAR(24),
        "rank" INTEGER,
        "rank_total" INTEGER,
        "percentile" NUMERIC(6, 2),
        "source_name" VARCHAR(100) NOT NULL DEFAULT 'Elsevier Scopus Serial Title API',
        "source_identifier" VARCHAR(100),
        "source_url" TEXT,
        "metric_status" VARCHAR(32) DEFAULT 'Complete',
        "verified_status" VARCHAR(32) NOT NULL DEFAULT 'verified',
        "previous_value" JSONB,
        "last_refresh_job_id" UUID REFERENCES "publication_metrics_refresh_jobs"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "retrieved_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "uq_journal_metrics_history_identity"
          UNIQUE ("journal_id", "metric_name", "metric_year", "source_name", "subject_category")
      );

      CREATE INDEX IF NOT EXISTS "idx_journal_metrics_history_journal_year"
      ON "journal_metrics_history" ("journal_id", "metric_year" DESC);

      CREATE TABLE IF NOT EXISTS "publication_metrics_refresh_details" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "refresh_job_id" UUID NOT NULL REFERENCES "publication_metrics_refresh_jobs"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "journal_id" UUID REFERENCES "journal_masters"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "journal_title" TEXT NOT NULL,
        "issn" VARCHAR(32),
        "e_issn" VARCHAR(32),
        "scopus_source_id" VARCHAR(50),
        "publications_count" INTEGER NOT NULL DEFAULT 0,
        "matched_by" VARCHAR(32) NOT NULL DEFAULT 'title',
        "status" VARCHAR(32) NOT NULL,
        "metrics_processed" INTEGER NOT NULL DEFAULT 0,
        "metrics_updated" INTEGER NOT NULL DEFAULT 0,
        "metrics_unchanged" INTEGER NOT NULL DEFAULT 0,
        "failed_metrics" INTEGER NOT NULL DEFAULT 0,
        "previous_values" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "new_values" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "verification_issues" TEXT,
        "error_details" TEXT,
        "processed_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_pub_refresh_details_status"
          CHECK ("status" IN ('updated', 'unchanged', 'pending_verification', 'ambiguous', 'source_unavailable', 'failed'))
      );

      CREATE INDEX IF NOT EXISTS "idx_pub_refresh_details_job_status"
      ON "publication_metrics_refresh_details" ("refresh_job_id", "status");

      CREATE TABLE IF NOT EXISTS "journal_metric_audit_logs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "journal_id" UUID NOT NULL REFERENCES "journal_masters"("id") ON UPDATE CASCADE ON DELETE CASCADE,
        "publication_id" UUID REFERENCES "publications"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "refresh_job_id" UUID REFERENCES "publication_metrics_refresh_jobs"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "metric_name" VARCHAR(64) NOT NULL,
        "metric_year" INTEGER,
        "subject_category" VARCHAR(255),
        "previous_value" TEXT,
        "new_value" TEXT,
        "previous_source" VARCHAR(100),
        "new_source" VARCHAR(100),
        "updated_by" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "verification_status" VARCHAR(32) NOT NULL DEFAULT 'verified',
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS "idx_journal_metric_audit_logs_job"
      ON "journal_metric_audit_logs" ("refresh_job_id", "updated_at" DESC);

      ALTER TABLE "publications"
      ADD COLUMN IF NOT EXISTS "journal_master_id" UUID REFERENCES "journal_masters"("id") ON UPDATE CASCADE ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS "last_metrics_refresh_at" TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS "metrics_verification_status" VARCHAR(32);

      CREATE INDEX IF NOT EXISTS "idx_publications_journal_master_id"
      ON "publications" ("journal_master_id");
    `);

    // Enable Supabase RLS cleanly without breaking vanilla Postgres
    await queryInterface.sequelize.query(`
      DO $$
      DECLARE
        tbl TEXT;
      BEGIN
        FOREACH tbl IN ARRAY ARRAY[
          'journal_masters',
          'journal_metrics_history',
          'publication_metrics_refresh_jobs',
          'publication_metrics_refresh_details',
          'journal_metric_audit_logs'
        ]
        LOOP
          EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON %I;', tbl, tbl);
            EXECUTE format('CREATE POLICY "%s_service_role_all" ON %I FOR ALL TO service_role USING (true) WITH CHECK (true);', tbl, tbl);
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') AND tbl IN ('journal_masters', 'journal_metrics_history') THEN
            EXECUTE format('DROP POLICY IF EXISTS "%s_authenticated_read" ON %I;', tbl, tbl);
            EXECUTE format('CREATE POLICY "%s_authenticated_read" ON %I FOR SELECT TO authenticated USING (true);', tbl, tbl);
          END IF;
        END LOOP;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END $$;
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      ALTER TABLE "publications"
        DROP COLUMN IF EXISTS "journal_master_id",
        DROP COLUMN IF EXISTS "last_metrics_refresh_at",
        DROP COLUMN IF EXISTS "metrics_verification_status";
      DROP TABLE IF EXISTS "journal_metric_audit_logs";
      DROP TABLE IF EXISTS "publication_metrics_refresh_details";
      DROP TABLE IF EXISTS "journal_metrics_history";
      DROP TABLE IF EXISTS "publication_metrics_refresh_jobs";
      DROP TABLE IF EXISTS "journal_masters";
    `);
  }
};
