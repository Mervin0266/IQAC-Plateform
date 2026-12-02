'use strict';

/**
 * Migration: Centralised USD/INR Exchange Rate Management Tables
 * Adds additive tables for provider state, historical audit log, and manual overrides
 * with high-precision NUMERIC columns, integrity constraints, indexes, and RLS policies.
 */

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "currency_rate_state" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "base_currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
        "target_currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
        "exchange_rate" NUMERIC(18, 6) NOT NULL CHECK ("exchange_rate" > 0),
        "provider" VARCHAR(64) NOT NULL DEFAULT 'exchangerate-api',
        "provider_updated_at" TIMESTAMPTZ,
        "provider_next_update_at" TIMESTAMPTZ,
        "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "refresh_status" VARCHAR(32) NOT NULL DEFAULT 'ok',
        "last_error" TEXT,
        "last_attempt_at" TIMESTAMPTZ,
        "raw_payload_metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "uq_currency_rate_state_pair" UNIQUE ("base_currency", "target_currency")
      );

      CREATE INDEX IF NOT EXISTS "idx_currency_rate_state_next_update"
      ON "currency_rate_state" ("provider_next_update_at");

      CREATE TABLE IF NOT EXISTS "currency_rate_history" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "base_currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
        "target_currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
        "exchange_rate" NUMERIC(18, 6) NOT NULL CHECK ("exchange_rate" > 0),
        "provider" VARCHAR(64) NOT NULL,
        "source_type" VARCHAR(32) NOT NULL,
        "provider_updated_at" TIMESTAMPTZ,
        "provider_next_update_at" TIMESTAMPTZ,
        "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "actor_user_id" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "reason" TEXT,
        "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT "chk_currency_rate_history_source_type"
          CHECK ("source_type" IN ('provider', 'manual_override', 'override_cleared', 'override_expired'))
      );

      CREATE INDEX IF NOT EXISTS "idx_currency_rate_history_pair_created"
      ON "currency_rate_history" ("base_currency", "target_currency", "created_at" DESC);

      CREATE INDEX IF NOT EXISTS "idx_currency_rate_history_source_fetched"
      ON "currency_rate_history" ("source_type", "fetched_at" DESC);

      CREATE TABLE IF NOT EXISTS "currency_rate_overrides" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "base_currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
        "target_currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
        "override_rate" NUMERIC(18, 6) NOT NULL CHECK ("override_rate" > 0),
        "reason" TEXT NOT NULL,
        "expires_at" TIMESTAMPTZ NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_by" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "deactivated_by" UUID REFERENCES "users"("id") ON UPDATE CASCADE ON DELETE SET NULL,
        "deactivated_at" TIMESTAMPTZ,
        "deactivation_reason" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE UNIQUE INDEX IF NOT EXISTS "uq_currency_rate_overrides_active_pair"
      ON "currency_rate_overrides" ("base_currency", "target_currency")
      WHERE "is_active" = true;

      CREATE INDEX IF NOT EXISTS "idx_currency_rate_overrides_pair_active_exp"
      ON "currency_rate_overrides" ("base_currency", "target_currency", "is_active", "expires_at" DESC);
    `);

    // Enable Supabase PostgreSQL Row-Level Security without breaking vanilla PostgreSQL environments
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        ALTER TABLE "currency_rate_state" ENABLE ROW LEVEL SECURITY;
        ALTER TABLE "currency_rate_history" ENABLE ROW LEVEL SECURITY;
        ALTER TABLE "currency_rate_overrides" ENABLE ROW LEVEL SECURITY;

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'currency_rate_state' AND policyname = 'currency_rate_state_service_role_all') THEN
            CREATE POLICY "currency_rate_state_service_role_all" ON "currency_rate_state" FOR ALL TO service_role USING (true) WITH CHECK (true);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'currency_rate_history' AND policyname = 'currency_rate_history_service_role_all') THEN
            CREATE POLICY "currency_rate_history_service_role_all" ON "currency_rate_history" FOR ALL TO service_role USING (true) WITH CHECK (true);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'currency_rate_overrides' AND policyname = 'currency_rate_overrides_service_role_all') THEN
            CREATE POLICY "currency_rate_overrides_service_role_all" ON "currency_rate_overrides" FOR ALL TO service_role USING (true) WITH CHECK (true);
          END IF;
        END IF;

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'currency_rate_state' AND policyname = 'currency_rate_state_authenticated_read') THEN
            CREATE POLICY "currency_rate_state_authenticated_read" ON "currency_rate_state" FOR SELECT TO authenticated USING (true);
          END IF;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END $$;
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS "currency_rate_overrides";
      DROP TABLE IF EXISTS "currency_rate_history";
      DROP TABLE IF EXISTS "currency_rate_state";
    `);
  }
};
