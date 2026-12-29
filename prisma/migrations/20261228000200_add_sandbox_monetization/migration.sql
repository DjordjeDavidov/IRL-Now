-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'SAVED_SEARCH_MATCH';

-- CreateTable
CREATE TABLE "ai_search_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "state" VARCHAR(12) NOT NULL,

    CONSTRAINT "ai_search_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_provider_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID,
    "feature" VARCHAR(24) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "effective_model" VARCHAR(120),
    "pricing_version" VARCHAR(40) NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" VARCHAR(12) NOT NULL,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "reasoning_tokens" INTEGER,
    "cached_tokens" INTEGER,
    "duration_ms" INTEGER,
    "reserved_micros" INTEGER NOT NULL,
    "estimated_micros" INTEGER,

    CONSTRAINT "ai_provider_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_cache_days" (
    "day" DATE NOT NULL,
    "feature" VARCHAR(24) NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "misses" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ai_cache_days_pkey" PRIMARY KEY ("day","feature")
);

-- CreateTable
CREATE TABLE "membership_grants" (
    "account_id" UUID NOT NULL,
    "source" VARCHAR(16) NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "state" VARCHAR(16) NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "membership_grants_pkey" PRIMARY KEY ("account_id","source")
);

-- CreateTable
CREATE TABLE "subscription_events" (
    "id" VARCHAR(140) NOT NULL,
    "account_id" UUID NOT NULL,
    "provider" VARCHAR(24) NOT NULL,
    "event_type" VARCHAR(16) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_receipts" (
    "event_id" VARCHAR(140) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "pricing_version" VARCHAR(40) NOT NULL,

    CONSTRAINT "subscription_receipts_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "announcement_templates" (
    "id" VARCHAR(50) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(500) NOT NULL,

    CONSTRAINT "announcement_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_dismissals" (
    "template_id" VARCHAR(50) NOT NULL,
    "account_id" UUID NOT NULL,
    "dismissed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_dismissals_pkey" PRIMARY KEY ("template_id","account_id")
);

-- CreateTable
CREATE TABLE "discovery_preferences" (
    "account_id" UUID NOT NULL,
    "organic_affinities" BOOLEAN NOT NULL DEFAULT true,
    "personalized_ads" BOOLEAN NOT NULL DEFAULT false,
    "analytics_opt_out" BOOLEAN NOT NULL DEFAULT false,
    "destination_events" BOOLEAN NOT NULL DEFAULT false,
    "reset_at" TIMESTAMPTZ(6),

    CONSTRAINT "discovery_preferences_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "affinity_feedback" (
    "account_id" UUID NOT NULL,
    "interest_id" UUID NOT NULL,
    "snooze_until" TIMESTAMPTZ(6),
    "dismissed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "affinity_feedback_pkey" PRIMARY KEY ("account_id","interest_id")
);

-- CreateTable
CREATE TABLE "saved_discover_searches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "query" VARCHAR(120) NOT NULL,
    "city" VARCHAR(210) NOT NULL,
    "category" VARCHAR(120) NOT NULL,
    "time" VARCHAR(12) NOT NULL,
    "alerts" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_discover_searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_search_deliveries" (
    "search_id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,

    CONSTRAINT "saved_search_deliveries_pkey" PRIMARY KEY ("search_id","activity_id")
);

-- CreateTable
CREATE TABLE "destination_event_approvals" (
    "event_id" UUID NOT NULL,
    "region" VARCHAR(100) NOT NULL,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "destination_event_approvals_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "business_analytics_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID,
    "target_id" UUID NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "viewer_key" VARCHAR(64) NOT NULL,
    "bucket" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "target_kind" VARCHAR(12) NOT NULL,
    "objective" VARCHAR(20) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "area" VARCHAR(100) NOT NULL,
    "wider_region" BOOLEAN NOT NULL DEFAULT false,
    "state" VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "daily_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "cpm_minor" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "pricing_version" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaign_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "decision" VARCHAR(16) NOT NULL,
    "reason" VARCHAR(240) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_ledger" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "viewer_key" VARCHAR(64) NOT NULL,
    "day" DATE NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_feedback" (
    "campaign_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "kind" VARCHAR(12) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_feedback_pkey" PRIMARY KEY ("campaign_id","account_id")
);

-- CreateIndex
CREATE INDEX "ai_search_runs_account_id_started_at_idx" ON "ai_search_runs"("account_id", "started_at");

-- CreateIndex
CREATE INDEX "ai_provider_attempts_started_at_idx" ON "ai_provider_attempts"("started_at");

-- CreateIndex
CREATE INDEX "ai_provider_attempts_account_id_started_at_idx" ON "ai_provider_attempts"("account_id", "started_at");

-- CreateIndex
CREATE INDEX "ai_provider_attempts_feature_started_at_idx" ON "ai_provider_attempts"("feature", "started_at");

-- CreateIndex
CREATE INDEX "subscription_events_account_id_received_at_idx" ON "subscription_events"("account_id", "received_at");

-- CreateIndex
CREATE INDEX "saved_discover_searches_alerts_created_at_idx" ON "saved_discover_searches"("alerts", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "saved_discover_searches_account_id_query_city_category_ti_key" ON "saved_discover_searches"("account_id", "query", "city", "category", "time");

-- CreateIndex
CREATE INDEX "business_analytics_events_business_id_bucket_idx" ON "business_analytics_events"("business_id", "bucket");

-- CreateIndex
CREATE INDEX "business_analytics_events_bucket_idx" ON "business_analytics_events"("bucket");

-- CreateIndex
CREATE UNIQUE INDEX "business_analytics_events_target_id_kind_viewer_key_bucket_key" ON "business_analytics_events"("target_id", "kind", "viewer_key", "bucket");

-- CreateIndex
CREATE INDEX "promotion_campaigns_business_id_created_at_idx" ON "promotion_campaigns"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "promotion_campaigns_state_ends_at_idx" ON "promotion_campaigns"("state", "ends_at");

-- CreateIndex
CREATE INDEX "promotion_ledger_campaign_id_day_viewer_key_idx" ON "promotion_ledger"("campaign_id", "day", "viewer_key");

-- AddForeignKey
ALTER TABLE "ai_search_runs" ADD CONSTRAINT "ai_search_runs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_provider_attempts" ADD CONSTRAINT "ai_provider_attempts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_grants" ADD CONSTRAINT "membership_grants_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_receipts" ADD CONSTRAINT "subscription_receipts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "subscription_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_dismissals" ADD CONSTRAINT "announcement_dismissals_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "announcement_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_dismissals" ADD CONSTRAINT "announcement_dismissals_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_preferences" ADD CONSTRAINT "discovery_preferences_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affinity_feedback" ADD CONSTRAINT "affinity_feedback_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affinity_feedback" ADD CONSTRAINT "affinity_feedback_interest_id_fkey" FOREIGN KEY ("interest_id") REFERENCES "interests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_discover_searches" ADD CONSTRAINT "saved_discover_searches_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_search_deliveries" ADD CONSTRAINT "saved_search_deliveries_search_id_fkey" FOREIGN KEY ("search_id") REFERENCES "saved_discover_searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_search_deliveries" ADD CONSTRAINT "saved_search_deliveries_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destination_event_approvals" ADD CONSTRAINT "destination_event_approvals_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "business_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destination_event_approvals" ADD CONSTRAINT "destination_event_approvals_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_analytics_events" ADD CONSTRAINT "business_analytics_events_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "business_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_campaigns" ADD CONSTRAINT "promotion_campaigns_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "business_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_reviews" ADD CONSTRAINT "promotion_reviews_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "promotion_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_reviews" ADD CONSTRAINT "promotion_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_ledger" ADD CONSTRAINT "promotion_ledger_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "promotion_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_feedback" ADD CONSTRAINT "promotion_feedback_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "promotion_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_feedback" ADD CONSTRAINT "promotion_feedback_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Server-authoritative usage, membership, and promotion data.
DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'ai_search_runs', 'ai_provider_attempts', 'ai_cache_days',
    'membership_grants', 'subscription_events', 'subscription_receipts',
    'announcement_templates', 'announcement_dismissals', 'discovery_preferences',
    'affinity_feedback', 'saved_discover_searches', 'saved_search_deliveries',
    'destination_event_approvals', 'business_analytics_events', 'promotion_campaigns',
    'promotion_reviews', 'promotion_ledger', 'promotion_feedback'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', relation_name);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', relation_name);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', relation_name);
    END IF;
  END LOOP;
END $$;

ALTER TABLE membership_grants ADD CONSTRAINT membership_grants_valid_period
  CHECK (ends_at >= starts_at AND source IN ('GIFT', 'SANDBOX') AND state IN ('ACTIVE', 'CANCELLING', 'REFUNDED'));
ALTER TABLE ai_provider_attempts ADD CONSTRAINT ai_provider_attempts_nonnegative
  CHECK (reserved_micros >= 0 AND estimated_micros >= 0);
ALTER TABLE promotion_campaigns ADD CONSTRAINT promotion_campaigns_valid_terms
  CHECK (starts_at < ends_at AND daily_minor > 0 AND total_minor >= daily_minor
    AND cpm_minor > 0 AND currency = 'EUR' AND state IN (
      'DRAFT','PENDING_REVIEW','APPROVED','ACTIVE','PAUSED','EXPIRED','REJECTED','CANCELLED'));
ALTER TABLE promotion_ledger ADD CONSTRAINT promotion_ledger_valid_entry
  CHECK (amount_minor >= 0 AND kind IN ('IMPRESSION', 'CLICK', 'CREDIT'));
ALTER TABLE subscription_receipts ADD CONSTRAINT subscription_receipts_valid_amount
  CHECK (amount_minor >= 0 AND currency IN ('EUR','RSD'));

INSERT INTO announcement_templates (id, title, body) VALUES
  ('premium-welcome-v1', 'Welcome to IRL Now!',
   'Enjoy 3 months of Premium on us. No credit card. No payment. No automatic renewal.');
