-- =============================================================================
-- Supabase RLS hardening, initPlan optimizations, Realtime publication & Storage
-- Keeps all 26 application tables in `public` protected from unauthenticated
-- PostgREST Data API access while supporting server-side NestJS actor context.
-- =============================================================================

-- 0. Ensure Supabase role & auth.uid() shims exist on plain PostgreSQL (no-op on Supabase)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE plpgsql STABLE AS $fn$
    DECLARE
      raw_sub text;
    BEGIN
      raw_sub := COALESCE(
        NULLIF(current_setting('request.jwt.claim.sub', true), ''),
        (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      );
      IF raw_sub IS NULL THEN
        RETURN NULL;
      END IF;
      RETURN raw_sub::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RETURN NULL;
    END;
    $fn$;
    GRANT USAGE ON SCHEMA auth TO PUBLIC;
    GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;
  END IF;
END
$$;

-- 1. Enable RLS on all remaining tables in `public`
ALTER TABLE "vendor_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vendor_reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "category_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "listings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bulk_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reservations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "outcomes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "operations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "incidents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "incident_actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reliability_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reliability_decisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "temporary_restrictions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arrival_check_ins" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "missed_pickup_statements" ENABLE ROW LEVEL SECURITY;

-- 2. Rewrite initial policies to wrap current_setting() in (select ...) for
--    Postgres initPlan performance and use explicit TO clauses.

DROP POLICY IF EXISTS "catalog_revisions_select_all" ON "catalog_revisions";
CREATE POLICY "catalog_revisions_select_all" ON "catalog_revisions"
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "inbox_revisions_select_self" ON "inbox_revisions";
CREATE POLICY "inbox_revisions_select_self" ON "inbox_revisions"
  FOR SELECT TO authenticated
  USING (
    "supabase_auth_id" = (select auth.uid())::text
    OR "supabase_auth_id" = NULLIF((select current_setting('app.current_auth_id', true)), '')
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

DROP POLICY IF EXISTS "profiles_select_self_or_operator" ON "profiles";
CREATE POLICY "profiles_select_self_or_operator" ON "profiles"
  FOR SELECT
  USING (
    "id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR "supabase_auth_id" = NULLIF((select current_setting('app.current_auth_id', true)), '')
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

DROP POLICY IF EXISTS "organizations_select_member_or_operator" ON "organizations";
CREATE POLICY "organizations_select_member_or_operator" ON "organizations"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "organizations"."id"
        AND m."profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
        AND m."status" = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS "memberships_select_self_or_org_or_operator" ON "memberships";
CREATE POLICY "memberships_select_self_or_org_or_operator" ON "memberships"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR "profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR EXISTS (
      SELECT 1 FROM "memberships" m2
      WHERE m2."organization_id" = "memberships"."organization_id"
        AND m2."profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
        AND m2."status" = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS "vendor_applications_select_applicant_or_operator" ON "vendor_applications";
CREATE POLICY "vendor_applications_select_applicant_or_operator" ON "vendor_applications"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR "applicant_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
  );

DROP POLICY IF EXISTS "file_assets_select_authorized" ON "file_assets";
CREATE POLICY "file_assets_select_authorized" ON "file_assets"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR "is_public" = true
    OR "owner_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR (
      "organization_id" IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "file_assets"."organization_id"
          AND m."profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
          AND m."status" = 'ACTIVE'
      )
    )
  );

DROP POLICY IF EXISTS "activity_events_select_recipient_or_operator" ON "activity_events";
CREATE POLICY "activity_events_select_recipient_or_operator" ON "activity_events"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR "recipient_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
  );

DROP POLICY IF EXISTS "audit_events_select_operator_only" ON "audit_events";
CREATE POLICY "audit_events_select_operator_only" ON "audit_events"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
  );

-- 3. Minimal explicit policies for non-sensitive public projections & server-only
--    access (no blanket client writes anywhere in `public`).

CREATE POLICY "category_policies_select_active" ON "category_policies"
  FOR SELECT
  USING ("is_active" = true OR (select current_setting('app.is_operator', true)) = 'true');

CREATE POLICY "vendor_profiles_select_public_or_owner" ON "vendor_profiles"
  FOR SELECT
  USING (
    "verification_status" = 'VERIFIED'
    OR (select current_setting('app.is_operator', true)) = 'true'
    OR "personal_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR (
      "organization_id" IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "vendor_profiles"."organization_id"
          AND m."profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
          AND m."status" = 'ACTIVE'
      )
    )
  );

-- 4. Publish revision tables only to Supabase Realtime (idempotent).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'catalog_revisions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE "public"."catalog_revisions";
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'inbox_revisions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE "public"."inbox_revisions";
    END IF;
  END IF;
END
$$;

-- 5. Ensure private Storage bucket exists on Supabase (safe no-op on plain Postgres).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('agriloop-private', 'agriloop-private', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
