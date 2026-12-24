-- =============================================================================
-- Milestone 2: publish and discover stock (P02, P03, P13)
--  * draft-friendly listing columns and constraints that still bind on publication
--  * frozen published terms, minimum <= offered stock, lot supply immutability
--  * SECURITY DEFINER revision helpers so the runtime role can signal Realtime
--    without receiving direct write access to the revision tables
-- =============================================================================

-- 1. Drafts may be saved from any wizard step ---------------------------------

ALTER TABLE "listings" ADD COLUMN "form_details" JSONB;

ALTER TABLE "listings" ALTER COLUMN "pickup_start_at" DROP NOT NULL;
ALTER TABLE "listings" ALTER COLUMN "pickup_end_at" DROP NOT NULL;
ALTER TABLE "listings" ALTER COLUMN "eligibility_cutoff_at" DROP NOT NULL;

-- A zero-supply draft is allowed. Publication (below) requires positive supply.
ALTER TABLE "lots" DROP CONSTRAINT "lots_nonnegative_check";
ALTER TABLE "lots" ADD CONSTRAINT "lots_nonnegative_check" CHECK (
  "offered_qty" >= 0
  AND "available_qty" >= 0
  AND "held_qty" >= 0
  AND "collected_qty" >= 0
  AND "set_aside_qty" >= 0
);

-- Donations are always free. Sales need a positive rate once the draft is published.
ALTER TABLE "listings" DROP CONSTRAINT "listings_mode_price_check";
ALTER TABLE "listings" ADD CONSTRAINT "listings_mode_price_check" CHECK (
  ("mode" = 'DONATION' AND "unit_price_minor" = 0)
  OR ("mode" = 'SALE' AND ("status" = 'DRAFT' OR "status" = 'WITHDRAWN' OR "unit_price_minor" > 0))
);

ALTER TABLE "listings" ADD CONSTRAINT "listings_price_nonnegative_check" CHECK ("unit_price_minor" >= 0);

-- Everything except a draft must carry a complete collection window and consistent terms.
ALTER TABLE "listings" ADD CONSTRAINT "listings_published_complete_check" CHECK (
  "status" IN ('DRAFT', 'WITHDRAWN')
  OR (
    "pickup_start_at" IS NOT NULL
    AND "pickup_end_at" IS NOT NULL
    AND "eligibility_cutoff_at" IS NOT NULL
    AND length(btrim("title")) > 0
    AND length(btrim("description")) > 0
    AND length(btrim("private_directions")) > 0
    AND "category_policy_id" IS NOT NULL
  )
);

ALTER TABLE "listings" ADD CONSTRAINT "listings_stream_policy_check" CHECK (
  "status" IN ('DRAFT', 'WITHDRAWN')
  OR (
    "stream" = 'RETAIL' AND "min_order_qty" IS NULL AND "confirmation_policy" IS NULL
  )
  OR (
    "stream" = 'WHOLESALE'
    AND "min_order_qty" IS NOT NULL
    AND "confirmation_policy" IS NOT NULL
    AND "loading_notes" IS NOT NULL
    AND length(btrim("loading_notes")) > 0
  )
);

-- 2. Minimum <= offered, positive supply on publication, frozen published terms --

CREATE OR REPLACE FUNCTION agriloop_listing_guard() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  lot_offered INTEGER;
BEGIN
  SELECT "offered_qty" INTO lot_offered FROM "lots" WHERE "id" = NEW."lot_id";

  IF NEW."min_order_qty" IS NOT NULL AND lot_offered IS NOT NULL AND NEW."min_order_qty" > lot_offered THEN
    RAISE EXCEPTION 'listing minimum % exceeds offered stock %', NEW."min_order_qty", lot_offered
      USING ERRCODE = '23514';
  END IF;

  IF NEW."status" NOT IN ('DRAFT', 'WITHDRAWN') AND COALESCE(lot_offered, 0) <= 0 THEN
    RAISE EXCEPTION 'a published listing requires positive supply' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."status" <> 'DRAFT' THEN
    IF NEW."lot_id" IS DISTINCT FROM OLD."lot_id"
      OR NEW."vendor_id" IS DISTINCT FROM OLD."vendor_id"
      OR NEW."category_policy_id" IS DISTINCT FROM OLD."category_policy_id"
      OR NEW."stream" IS DISTINCT FROM OLD."stream"
      OR NEW."mode" IS DISTINCT FROM OLD."mode"
      OR NEW."confirmation_policy" IS DISTINCT FROM OLD."confirmation_policy"
      OR NEW."title" IS DISTINCT FROM OLD."title"
      OR NEW."description" IS DISTINCT FROM OLD."description"
      OR NEW."area_key" IS DISTINCT FROM OLD."area_key"
      OR NEW."private_directions" IS DISTINCT FROM OLD."private_directions"
      OR NEW."loading_notes" IS DISTINCT FROM OLD."loading_notes"
      OR NEW."form_details" IS DISTINCT FROM OLD."form_details"
      OR NEW."unit_price_minor" IS DISTINCT FROM OLD."unit_price_minor"
      OR NEW."min_order_qty" IS DISTINCT FROM OLD."min_order_qty"
      OR NEW."pickup_start_at" IS DISTINCT FROM OLD."pickup_start_at"
      OR NEW."pickup_end_at" IS DISTINCT FROM OLD."pickup_end_at"
      OR NEW."eligibility_cutoff_at" IS DISTINCT FROM OLD."eligibility_cutoff_at"
    THEN
      RAISE EXCEPTION 'published listing terms are frozen' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "listings_guard_trg"
  BEFORE INSERT OR UPDATE ON "listings"
  FOR EACH ROW EXECUTE FUNCTION agriloop_listing_guard();

-- Offered supply of a lot is immutable once its listing leaves draft; a lot is never re-used as new stock.
CREATE OR REPLACE FUNCTION agriloop_lot_guard() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."offered_qty" IS DISTINCT FROM OLD."offered_qty"
    AND EXISTS (
      SELECT 1 FROM "listings" l WHERE l."lot_id" = NEW."id" AND l."status" <> 'DRAFT'
    )
  THEN
    RAISE EXCEPTION 'offered supply of a published lot is frozen' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "lots_guard_trg"
  BEFORE UPDATE ON "lots"
  FOR EACH ROW EXECUTE FUNCTION agriloop_lot_guard();

-- 3. Realtime revision helpers (P13) -------------------------------------------
-- The runtime role cannot write the revision tables directly. These helpers run
-- as the migration owner, lock rows in stable key order and are invoked from
-- the same transaction as the business change.

CREATE OR REPLACE FUNCTION bump_catalog_revision(p_area_keys TEXT[]) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  area TEXT;
BEGIN
  FOR area IN SELECT DISTINCT k FROM unnest(p_area_keys) AS k WHERE k IS NOT NULL ORDER BY k LOOP
    INSERT INTO "catalog_revisions" ("area_key", "revision", "updated_at")
    VALUES (area, 2, now())
    ON CONFLICT ("area_key")
    DO UPDATE SET "revision" = "catalog_revisions"."revision" + 1, "updated_at" = now();
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION bump_inbox_revision(p_profile_ids UUID[]) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT p."id", p."supabase_auth_id"
    FROM "profiles" p
    WHERE p."id" = ANY (p_profile_ids)
    ORDER BY p."supabase_auth_id"
  LOOP
    INSERT INTO "inbox_revisions" ("supabase_auth_id", "profile_id", "revision", "updated_at")
    VALUES (rec."supabase_auth_id", rec."id", 2, now())
    ON CONFLICT ("supabase_auth_id")
    DO UPDATE SET "revision" = "inbox_revisions"."revision" + 1, "updated_at" = now();
  END LOOP;
END;
$$;

DO $$
BEGIN
  REVOKE ALL ON FUNCTION bump_catalog_revision(TEXT[]) FROM PUBLIC;
  REVOKE ALL ON FUNCTION bump_inbox_revision(UUID[]) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION bump_catalog_revision(TEXT[]) FROM anon;
    REVOKE ALL ON FUNCTION bump_inbox_revision(UUID[]) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION bump_catalog_revision(TEXT[]) FROM authenticated;
    REVOKE ALL ON FUNCTION bump_inbox_revision(UUID[]) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agriloop_runtime') THEN
    GRANT EXECUTE ON FUNCTION bump_catalog_revision(TEXT[]) TO agriloop_runtime;
    GRANT EXECUTE ON FUNCTION bump_inbox_revision(UUID[]) TO agriloop_runtime;
  END IF;
END
$$;

-- 4. Query support for discovery ------------------------------------------------

CREATE INDEX "listings_status_published_at_idx" ON "listings"("status", "published_at" DESC, "id");

-- 5. Non-recursive RLS helpers, Realtime table privileges & runtime policies ---

CREATE OR REPLACE FUNCTION is_active_org_member(p_org_id UUID) RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "memberships" m
    WHERE m."organization_id" = p_org_id
      AND m."profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
      AND m."status" = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION is_vendor_owner_or_member(p_vendor_id UUID) RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "vendor_profiles" vp
    LEFT JOIN "memberships" m
      ON m."organization_id" = vp."organization_id"
      AND m."status" = 'ACTIVE'
      AND m."profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
    WHERE vp."id" = p_vendor_id
      AND (
        vp."personal_profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
        OR m."id" IS NOT NULL
      )
  );
$$;

CREATE OR REPLACE FUNCTION is_public_vendor(p_vendor_id UUID) RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM "vendor_profiles" vp
    LEFT JOIN "organizations" o ON o."id" = vp."organization_id"
    WHERE vp."id" = p_vendor_id
      AND (
        vp."owner_type" = 'PERSONAL'
        OR (vp."owner_type" = 'ORGANIZATION' AND o."status" = 'APPROVED')
      )
  );
$$;

-- Replace recursive membership/org/vendor policies with non-recursive helpers
DROP POLICY IF EXISTS "organizations_select_member_or_operator" ON "organizations";
CREATE POLICY "organizations_select_member_or_operator" ON "organizations"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR is_active_org_member("id")
  );

DROP POLICY IF EXISTS "memberships_select_self_or_org_or_operator" ON "memberships";
CREATE POLICY "memberships_select_self_or_org_or_operator" ON "memberships"
  FOR SELECT
  USING (
    (select current_setting('app.is_operator', true)) = 'true'
    OR "profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR is_active_org_member("organization_id")
  );

DROP POLICY IF EXISTS "vendor_profiles_select_public_or_owner" ON "vendor_profiles";
CREATE POLICY "vendor_profiles_select_public_or_owner" ON "vendor_profiles"
  FOR SELECT
  USING (
    is_public_vendor("id")
    OR is_vendor_owner_or_member("id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

-- Realtime revision policies: allow anon/authenticated read per contract + runtime role read
DROP POLICY IF EXISTS "catalog_revisions_select_all" ON "catalog_revisions";
CREATE POLICY "catalog_revisions_select_all" ON "catalog_revisions"
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "inbox_revisions_select_self" ON "inbox_revisions";
CREATE POLICY "inbox_revisions_select_self" ON "inbox_revisions"
  FOR SELECT
  USING (
    "supabase_auth_id" = (select auth.uid())::text
    OR "supabase_auth_id" = NULLIF((select current_setting('app.current_auth_id', true)), '')
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

-- Lots & listings policies for server-side runtime role (never anon/authenticated)
CREATE POLICY "lots_runtime_select" ON "lots"
  FOR SELECT
  USING (
    is_public_vendor("vendor_id")
    OR is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "lots_runtime_write" ON "lots"
  FOR ALL
  USING (
    is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  )
  WITH CHECK (
    is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "listings_runtime_select" ON "listings"
  FOR SELECT
  USING (
    ("status" <> 'DRAFT' AND is_public_vendor("vendor_id"))
    OR is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "listings_runtime_write" ON "listings"
  FOR ALL
  USING (
    is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  )
  WITH CHECK (
    is_vendor_owner_or_member("vendor_id")
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

-- Operations, activity, audit, restrictions, requests & reservations for runtime role
CREATE POLICY "operations_runtime_self" ON "operations"
  FOR ALL
  USING (
    "actor_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR (select current_setting('app.is_operator', true)) = 'true'
  )
  WITH CHECK (
    "actor_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "activity_events_runtime_insert" ON "activity_events"
  FOR INSERT
  WITH CHECK (
    NULLIF((select current_setting('app.current_profile_id', true)), '') IS NOT NULL
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "audit_events_runtime_insert" ON "audit_events"
  FOR INSERT
  WITH CHECK (
    NULLIF((select current_setting('app.current_profile_id', true)), '') IS NOT NULL
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "temporary_restrictions_runtime_select" ON "temporary_restrictions"
  FOR SELECT
  USING (
    "profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR ("organization_id" IS NOT NULL AND is_active_org_member("organization_id"))
    OR ("vendor_profile_id" IS NOT NULL AND is_vendor_owner_or_member("vendor_profile_id"))
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "reservations_runtime_access" ON "reservations"
  FOR ALL
  USING (
    "requester_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR "collector_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR ("acting_organization_id" IS NOT NULL AND is_active_org_member("acting_organization_id"))
    OR EXISTS (
      SELECT 1 FROM "listings" l
      WHERE l."id" = "reservations"."listing_id" AND is_vendor_owner_or_member(l."vendor_id")
    )
    OR (select current_setting('app.is_operator', true)) = 'true'
  )
  WITH CHECK (
    "requester_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR ("acting_organization_id" IS NOT NULL AND is_active_org_member("acting_organization_id"))
    OR EXISTS (
      SELECT 1 FROM "listings" l
      WHERE l."id" = "reservations"."listing_id" AND is_vendor_owner_or_member(l."vendor_id")
    )
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

CREATE POLICY "bulk_requests_runtime_access" ON "bulk_requests"
  FOR ALL
  USING (
    "requester_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR "collector_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR ("acting_organization_id" IS NOT NULL AND is_active_org_member("acting_organization_id"))
    OR EXISTS (
      SELECT 1 FROM "listings" l
      WHERE l."id" = "bulk_requests"."listing_id" AND is_vendor_owner_or_member(l."vendor_id")
    )
    OR (select current_setting('app.is_operator', true)) = 'true'
  )
  WITH CHECK (
    "requester_profile_id"::text = NULLIF((select current_setting('app.current_profile_id', true)), '')
    OR ("acting_organization_id" IS NOT NULL AND is_active_org_member("acting_organization_id"))
    OR EXISTS (
      SELECT 1 FROM "listings" l
      WHERE l."id" = "bulk_requests"."listing_id" AND is_vendor_owner_or_member(l."vendor_id")
    )
    OR (select current_setting('app.is_operator', true)) = 'true'
  );

-- Strictly restrict anon and authenticated table privileges to Realtime revision reads ONLY.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT USAGE ON SCHEMA public TO anon;
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
    GRANT SELECT ON "catalog_revisions" TO anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT USAGE ON SCHEMA public TO authenticated;
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;
    GRANT SELECT ON "catalog_revisions", "inbox_revisions" TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agriloop_runtime') THEN
    GRANT USAGE ON SCHEMA public TO agriloop_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO agriloop_runtime;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO agriloop_runtime;
    REVOKE INSERT, UPDATE, DELETE ON "catalog_revisions", "inbox_revisions" FROM agriloop_runtime;
  END IF;
END
$$;
