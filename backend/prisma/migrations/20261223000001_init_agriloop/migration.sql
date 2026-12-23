-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('VENDOR', 'RECIPIENT');
CREATE TYPE "OrganizationStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'SUSPENDED');
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'MANAGER', 'STAFF', 'COLLECTOR');
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'REVOKED');
CREATE TYPE "VendorOwnerType" AS ENUM ('PERSONAL', 'ORGANIZATION');
CREATE TYPE "VendorVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'DECLINED');
CREATE TYPE "ApplicationType" AS ENUM ('PERSONAL_VENDOR', 'VENDOR_ORGANIZATION');
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'SUSPENDED');
CREATE TYPE "FoodStream" AS ENUM ('RETAIL', 'WHOLESALE');
CREATE TYPE "OfferMode" AS ENUM ('SALE', 'DONATION');
CREATE TYPE "ConfirmationPolicy" AS ENUM ('INSTANT', 'MANUAL');
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXHAUSTED', 'EXPIRED', 'SUSPENDED', 'WITHDRAWN');
CREATE TYPE "BulkRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'CLOSED');
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'COLLECTED', 'PARTIALLY_COLLECTED', 'REJECTED', 'CANCELLED', 'VENDOR_CANCELLED', 'NO_SHOW', 'BLOCKED');
CREATE TYPE "PaymentReportStatus" AS ENUM ('UNREPORTED', 'PAID_AT_PICKUP', 'UNPAID');
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED');
CREATE TYPE "ReliabilityRole" AS ENUM ('CUSTOMER', 'VENDOR');
CREATE TYPE "ReliabilityOutcome" AS ENUM ('PENDING', 'OK', 'CONFIRMED_VIOLATION', 'EXCLUDED');
CREATE TYPE "PenaltyType" AS ENUM ('WARNING', 'FINAL_WARNING', 'EXTRA_WARNING', 'SUSPENSION_3_DAYS', 'SUSPENSION_7_DAYS', 'SUSPENSION_30_DAYS', 'OPERATOR_REVIEW');
CREATE TYPE "ArrivalSource" AS ENUM ('SIMULATED', 'DEVICE_COARSE');

-- CreateTable: profiles
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "supabase_auth_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "full_name" TEXT NOT NULL,
    "is_operator" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "profiles_supabase_auth_id_key" ON "profiles"("supabase_auth_id");
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- CreateTable: organizations
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "organization_type" "OrganizationType" NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'PENDING',
    "registration_details" TEXT,
    "contact_number" TEXT,
    "operating_address" TEXT,
    "activity_description" TEXT,
    "area_key" TEXT NOT NULL DEFAULT 'colombo-03',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "organizations_status_organization_type_idx" ON "organizations"("status", "organization_type");

-- CreateTable: memberships
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "role" "OrganizationRole" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "memberships_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "memberships_organization_id_profile_id_key" ON "memberships"("organization_id", "profile_id");
CREATE INDEX "memberships_profile_id_status_idx" ON "memberships"("profile_id", "status");

-- CreateTable: vendor_profiles
CREATE TABLE "vendor_profiles" (
    "id" UUID NOT NULL,
    "owner_type" "VendorOwnerType" NOT NULL,
    "personal_profile_id" UUID,
    "organization_id" UUID,
    "public_display_name" TEXT NOT NULL,
    "area_key" TEXT NOT NULL,
    "bio" TEXT,
    "verification_status" "VendorVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "active_listing_limit" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "vendor_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vendor_profiles_personal_profile_id_fkey" FOREIGN KEY ("personal_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vendor_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vendor_profiles_owner_xor_check" CHECK (
      ("owner_type" = 'PERSONAL' AND "personal_profile_id" IS NOT NULL AND "organization_id" IS NULL)
      OR ("owner_type" = 'ORGANIZATION' AND "organization_id" IS NOT NULL AND "personal_profile_id" IS NULL)
    ),
    CONSTRAINT "vendor_profiles_listing_limit_check" CHECK ("active_listing_limit" > 0)
);
CREATE UNIQUE INDEX "vendor_profiles_personal_profile_id_key" ON "vendor_profiles"("personal_profile_id");
CREATE UNIQUE INDEX "vendor_profiles_organization_id_key" ON "vendor_profiles"("organization_id");
CREATE INDEX "vendor_profiles_area_key_verification_status_idx" ON "vendor_profiles"("area_key", "verification_status");

-- CreateTable: vendor_applications
CREATE TABLE "vendor_applications" (
    "id" UUID NOT NULL,
    "application_type" "ApplicationType" NOT NULL,
    "applicant_profile_id" UUID NOT NULL,
    "vendor_profile_id" UUID,
    "organization_id" UUID,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "full_name" TEXT NOT NULL,
    "verified_email" TEXT NOT NULL,
    "contact_number" TEXT NOT NULL,
    "operating_address" TEXT NOT NULL,
    "activity_description" TEXT NOT NULL,
    "organization_name" TEXT,
    "registration_details" TEXT,
    "photo_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "vendor_applications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vendor_applications_applicant_profile_id_fkey" FOREIGN KEY ("applicant_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vendor_applications_vendor_profile_id_fkey" FOREIGN KEY ("vendor_profile_id") REFERENCES "vendor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "vendor_applications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "vendor_applications_status_application_type_submitted_at_idx" ON "vendor_applications"("status", "application_type", "submitted_at");

-- CreateTable: vendor_reviews
CREATE TABLE "vendor_reviews" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "reviewer_profile_id" UUID NOT NULL,
    "decision" "ApplicationStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "reviewed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "vendor_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vendor_reviews_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "vendor_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vendor_reviews_reviewer_profile_id_fkey" FOREIGN KEY ("reviewer_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "vendor_reviews_application_id_reviewed_at_idx" ON "vendor_reviews"("application_id", "reviewed_at");

-- CreateTable: file_assets
CREATE TABLE "file_assets" (
    "id" UUID NOT NULL,
    "bucket" TEXT NOT NULL,
    "object_path" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "owner_profile_id" UUID NOT NULL,
    "organization_id" UUID,
    "original_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "file_assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "file_assets_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "file_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "file_assets_size_check" CHECK ("size_bytes" >= 0)
);
CREATE UNIQUE INDEX "file_assets_object_path_key" ON "file_assets"("object_path");
CREATE INDEX "file_assets_owner_profile_id_idx" ON "file_assets"("owner_profile_id");
CREATE INDEX "file_assets_organization_id_idx" ON "file_assets"("organization_id");

-- CreateTable: category_policies
CREATE TABLE "category_policies" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "stream" "FoodStream" NOT NULL,
    "label" TEXT NOT NULL,
    "form_schema" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "category_policies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "category_policies_code_version_key" ON "category_policies"("code", "version");

-- CreateTable: lots
CREATE TABLE "lots" (
    "id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "external_lot_ref" TEXT NOT NULL,
    "unit_label" TEXT NOT NULL,
    "offered_qty" INTEGER NOT NULL,
    "available_qty" INTEGER NOT NULL,
    "held_qty" INTEGER NOT NULL,
    "collected_qty" INTEGER NOT NULL,
    "set_aside_qty" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "lots_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendor_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "lots_nonnegative_check" CHECK (
      "offered_qty" > 0
      AND "available_qty" >= 0
      AND "held_qty" >= 0
      AND "collected_qty" >= 0
      AND "set_aside_qty" >= 0
    ),
    CONSTRAINT "lots_balance_conservation_check" CHECK (
      "offered_qty" = "available_qty" + "held_qty" + "collected_qty" + "set_aside_qty"
    )
);
CREATE UNIQUE INDEX "lots_vendor_id_external_lot_ref_key" ON "lots"("vendor_id", "external_lot_ref");

-- CreateTable: listings
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "category_policy_id" UUID,
    "stream" "FoodStream" NOT NULL,
    "mode" "OfferMode" NOT NULL,
    "confirmation_policy" "ConfirmationPolicy",
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "area_key" TEXT NOT NULL,
    "private_directions" TEXT NOT NULL,
    "loading_notes" TEXT,
    "unit_price_minor" INTEGER NOT NULL DEFAULT 0,
    "min_order_qty" INTEGER,
    "pickup_start_at" TIMESTAMPTZ(6) NOT NULL,
    "pickup_end_at" TIMESTAMPTZ(6) NOT NULL,
    "eligibility_cutoff_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by_profile_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "listings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "listings_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "listings_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendor_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "listings_category_policy_id_fkey" FOREIGN KEY ("category_policy_id") REFERENCES "category_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "listings_window_check" CHECK (
      "pickup_start_at" < "pickup_end_at" AND "pickup_end_at" <= "eligibility_cutoff_at"
    ),
    CONSTRAINT "listings_mode_price_check" CHECK (
      ("mode" = 'DONATION' AND "unit_price_minor" = 0)
      OR ("mode" = 'SALE' AND "unit_price_minor" > 0)
    ),
    CONSTRAINT "listings_wholesale_min_check" CHECK (
      "stream" <> 'WHOLESALE' OR ("min_order_qty" IS NULL OR "min_order_qty" > 0)
    )
);
CREATE UNIQUE INDEX "listings_lot_id_key" ON "listings"("lot_id");
CREATE INDEX "listings_area_key_status_stream_mode_pickup_end_at_id_idx" ON "listings"("area_key", "status", "stream", "mode", "pickup_end_at", "id");
CREATE INDEX "listings_vendor_id_status_idx" ON "listings"("vendor_id", "status");

-- CreateTable: bulk_requests
CREATE TABLE "bulk_requests" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "requester_profile_id" UUID NOT NULL,
    "acting_organization_id" UUID,
    "collector_profile_id" UUID NOT NULL,
    "requested_grams" INTEGER NOT NULL,
    "arrival_slot_at" TIMESTAMPTZ(6) NOT NULL,
    "capacity_acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "status" "BulkRequestStatus" NOT NULL DEFAULT 'PENDING',
    "decision_reason" TEXT,
    "decided_by_profile_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bulk_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bulk_requests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bulk_requests_requester_profile_id_fkey" FOREIGN KEY ("requester_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bulk_requests_acting_organization_id_fkey" FOREIGN KEY ("acting_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bulk_requests_collector_profile_id_fkey" FOREIGN KEY ("collector_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bulk_requests_qty_check" CHECK ("requested_grams" > 0)
);
CREATE INDEX "bulk_requests_listing_id_status_idx" ON "bulk_requests"("listing_id", "status");
CREATE INDEX "bulk_requests_requester_profile_id_status_idx" ON "bulk_requests"("requester_profile_id", "status");

-- CreateTable: reservations
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "bulk_request_id" UUID,
    "requester_profile_id" UUID NOT NULL,
    "acting_organization_id" UUID,
    "collector_profile_id" UUID NOT NULL,
    "held_qty" INTEGER NOT NULL,
    "unit_price_minor_snapshot" INTEGER NOT NULL,
    "estimated_total_minor" INTEGER NOT NULL,
    "platform_fee_minor" INTEGER NOT NULL DEFAULT 0,
    "terms_snapshot" JSONB NOT NULL,
    "pickup_reference_hash" TEXT NOT NULL,
    "pickup_reference_cipher" TEXT NOT NULL,
    "pickup_deadline_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "status_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reservations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reservations_bulk_request_id_fkey" FOREIGN KEY ("bulk_request_id") REFERENCES "bulk_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reservations_requester_profile_id_fkey" FOREIGN KEY ("requester_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reservations_acting_organization_id_fkey" FOREIGN KEY ("acting_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reservations_collector_profile_id_fkey" FOREIGN KEY ("collector_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reservations_qty_check" CHECK ("held_qty" > 0),
    CONSTRAINT "reservations_amounts_check" CHECK (
      "unit_price_minor_snapshot" >= 0 AND "estimated_total_minor" >= 0 AND "platform_fee_minor" = 0
    )
);
CREATE UNIQUE INDEX "reservations_bulk_request_id_key" ON "reservations"("bulk_request_id");
CREATE INDEX "reservations_collector_profile_id_status_pickup_deadline_at_idx" ON "reservations"("collector_profile_id", "status", "pickup_deadline_at");
CREATE INDEX "reservations_acting_organization_id_status_idx" ON "reservations"("acting_organization_id", "status");

-- CreateTable: outcomes
CREATE TABLE "outcomes" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "measured_qty" INTEGER NOT NULL,
    "discrepancy_qty" INTEGER NOT NULL DEFAULT 0,
    "discrepancy_reason" TEXT,
    "measurement_basis" TEXT,
    "final_amount_minor" INTEGER NOT NULL,
    "vendor_actor_id" UUID NOT NULL,
    "completed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "outcomes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "outcomes_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outcomes_vendor_actor_id_fkey" FOREIGN KEY ("vendor_actor_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outcomes_qty_check" CHECK ("measured_qty" >= 0 AND "discrepancy_qty" >= 0 AND "final_amount_minor" >= 0)
);
CREATE UNIQUE INDEX "outcomes_reservation_id_key" ON "outcomes"("reservation_id");
CREATE INDEX "outcomes_completed_at_idx" ON "outcomes"("completed_at");

-- CreateTable: payment_reports
CREATE TABLE "payment_reports" (
    "id" UUID NOT NULL,
    "outcome_id" UUID NOT NULL,
    "status" "PaymentReportStatus" NOT NULL DEFAULT 'UNREPORTED',
    "amount_minor" INTEGER NOT NULL,
    "reported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_reports_outcome_id_fkey" FOREIGN KEY ("outcome_id") REFERENCES "outcomes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_reports_amount_check" CHECK ("amount_minor" >= 0)
);
CREATE UNIQUE INDEX "payment_reports_outcome_id_key" ON "payment_reports"("outcome_id");

-- CreateTable: operations
CREATE TABLE "operations" (
    "id" UUID NOT NULL,
    "actor_profile_id" UUID NOT NULL,
    "acting_context" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "input_fingerprint" TEXT NOT NULL,
    "result_id" TEXT,
    "response_payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "operations_actor_context_action_key_key" ON "operations"("actor_profile_id", "acting_context", "action", "idempotency_key");

-- CreateTable: activity_events
CREATE TABLE "activity_events" (
    "id" UUID NOT NULL,
    "recipient_profile_id" UUID NOT NULL,
    "acting_context" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "activity_events_recipient_profile_id_fkey" FOREIGN KEY ("recipient_profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "activity_events_recipient_profile_id_created_at_id_idx" ON "activity_events"("recipient_profile_id", "created_at", "id");

-- CreateTable: audit_events
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "actor_profile_id" UUID,
    "acting_context" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "reason" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_events_actor_profile_id_fkey" FOREIGN KEY ("actor_profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_events_resource_type_resource_id_created_at_idx" ON "audit_events"("resource_type", "resource_id", "created_at");

-- CreateTable: incidents
CREATE TABLE "incidents" (
    "id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "reservation_id" UUID,
    "reporter_profile_id" UUID NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
    "narrative" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "incidents_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "incidents_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "incidents_reporter_profile_id_fkey" FOREIGN KEY ("reporter_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "incidents_status_created_at_idx" ON "incidents"("status", "created_at");

-- CreateTable: incident_actions
CREATE TABLE "incident_actions" (
    "id" UUID NOT NULL,
    "incident_id" UUID NOT NULL,
    "operator_profile_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "incident_actions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "incident_actions_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "incident_actions_operator_profile_id_fkey" FOREIGN KEY ("operator_profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: reliability_records
CREATE TABLE "reliability_records" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "side" "ReliabilityRole" NOT NULL,
    "customer_profile_id" UUID,
    "customer_organization_id" UUID,
    "vendor_profile_id" UUID,
    "assessed_outcome" "ReliabilityOutcome" NOT NULL DEFAULT 'PENDING',
    "policy_version" TEXT NOT NULL DEFAULT 'mvp-v1',
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reliability_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reliability_records_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reliability_records_customer_profile_id_fkey" FOREIGN KEY ("customer_profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reliability_records_customer_organization_id_fkey" FOREIGN KEY ("customer_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reliability_records_vendor_profile_id_fkey" FOREIGN KEY ("vendor_profile_id") REFERENCES "vendor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "reliability_records_reservation_id_side_key" ON "reliability_records"("reservation_id", "side");

-- CreateTable: reliability_decisions
CREATE TABLE "reliability_decisions" (
    "id" UUID NOT NULL,
    "role" "ReliabilityRole" NOT NULL,
    "profile_id" UUID,
    "organization_id" UUID,
    "vendor_profile_id" UUID,
    "trigger_ref_id" TEXT NOT NULL,
    "violation_count_30" INTEGER NOT NULL,
    "eligible_count_90" INTEGER NOT NULL,
    "score_ratio_90" DOUBLE PRECISION,
    "penalty_type" "PenaltyType" NOT NULL,
    "is_extra_warning" BOOLEAN NOT NULL DEFAULT false,
    "decided_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reliability_decisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reliability_decisions_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reliability_decisions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "reliability_decisions_vendor_profile_id_fkey" FOREIGN KEY ("vendor_profile_id") REFERENCES "vendor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable: temporary_restrictions
CREATE TABLE "temporary_restrictions" (
    "id" UUID NOT NULL,
    "role" "ReliabilityRole" NOT NULL,
    "profile_id" UUID,
    "organization_id" UUID,
    "vendor_profile_id" UUID,
    "reason" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "temporary_restrictions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "temporary_restrictions_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "temporary_restrictions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "temporary_restrictions_vendor_profile_id_fkey" FOREIGN KEY ("vendor_profile_id") REFERENCES "vendor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "temporary_restrictions_window_check" CHECK ("starts_at" < "ends_at")
);
CREATE INDEX "temporary_restrictions_ends_at_idx" ON "temporary_restrictions"("ends_at");

-- CreateTable: arrival_check_ins
CREATE TABLE "arrival_check_ins" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "collector_id" UUID NOT NULL,
    "source" "ArrivalSource" NOT NULL,
    "proximity_result" TEXT NOT NULL,
    "checked_in_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "arrival_check_ins_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "arrival_check_ins_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "arrival_check_ins_collector_id_fkey" FOREIGN KEY ("collector_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "arrival_check_ins_reservation_id_key" ON "arrival_check_ins"("reservation_id");

-- CreateTable: missed_pickup_statements
CREATE TABLE "missed_pickup_statements" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "side" "ReliabilityRole" NOT NULL,
    "author_id" UUID NOT NULL,
    "outcome_claim" TEXT NOT NULL,
    "private_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "missed_pickup_statements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "missed_pickup_statements_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "missed_pickup_statements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "missed_pickup_statements_reservation_id_side_key" ON "missed_pickup_statements"("reservation_id", "side");

-- CreateTable: catalog_revisions
CREATE TABLE "catalog_revisions" (
    "area_key" TEXT NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "catalog_revisions_pkey" PRIMARY KEY ("area_key")
);

-- CreateTable: inbox_revisions
CREATE TABLE "inbox_revisions" (
    "supabase_auth_id" TEXT NOT NULL,
    "profile_id" UUID NOT NULL,
    "revision" BIGINT NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inbox_revisions_pkey" PRIMARY KEY ("supabase_auth_id"),
    CONSTRAINT "inbox_revisions_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "inbox_revisions_profile_id_key" ON "inbox_revisions"("profile_id");

-- =============================================================================
-- Row-Level Security (RLS) Policies for Pooled Connections & Realtime
-- =============================================================================

ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vendor_applications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "file_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activity_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "catalog_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "inbox_revisions" ENABLE ROW LEVEL SECURITY;

-- Public catalog revision signal: readable by everyone, no client writes.
CREATE POLICY "catalog_revisions_select_all" ON "catalog_revisions"
  FOR SELECT USING (true);

-- Private inbox revision signal: readable only by owning Supabase Auth ID or operator.
CREATE POLICY "inbox_revisions_select_self" ON "inbox_revisions"
  FOR SELECT USING (
    "supabase_auth_id" = NULLIF(current_setting('app.current_auth_id', true), '')
    OR current_setting('app.is_operator', true) = 'true'
  );

-- Profiles: visible to self or operator (or internal auth sync check).
CREATE POLICY "profiles_select_self_or_operator" ON "profiles"
  FOR SELECT USING (
    "id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
    OR "supabase_auth_id" = NULLIF(current_setting('app.current_auth_id', true), '')
    OR current_setting('app.is_operator', true) = 'true'
  );

-- Organizations: visible to active members or operator.
CREATE POLICY "organizations_select_member_or_operator" ON "organizations"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "organizations"."id"
        AND m."profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
        AND m."status" = 'ACTIVE'
    )
  );

-- Memberships: visible to member, co-members in same org, or operator.
CREATE POLICY "memberships_select_self_or_org_or_operator" ON "memberships"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
    OR "profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
    OR EXISTS (
      SELECT 1 FROM "memberships" m2
      WHERE m2."organization_id" = "memberships"."organization_id"
        AND m2."profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
        AND m2."status" = 'ACTIVE'
    )
  );

-- Vendor applications: strictly applicant or operator.
CREATE POLICY "vendor_applications_select_applicant_or_operator" ON "vendor_applications"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
    OR "applicant_profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
  );

-- File assets: owner, active member of owning org, or operator.
CREATE POLICY "file_assets_select_authorized" ON "file_assets"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
    OR "is_public" = true
    OR "owner_profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
    OR (
      "organization_id" IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "file_assets"."organization_id"
          AND m."profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
          AND m."status" = 'ACTIVE'
      )
    )
  );

-- Activity events: strictly recipient or operator.
CREATE POLICY "activity_events_select_recipient_or_operator" ON "activity_events"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
    OR "recipient_profile_id"::text = NULLIF(current_setting('app.current_profile_id', true), '')
  );

-- Audit events: strictly operator.
CREATE POLICY "audit_events_select_operator_only" ON "audit_events"
  FOR SELECT USING (
    current_setting('app.is_operator', true) = 'true'
  );

-- Grant table privileges to non-superuser runtime role when present (local Docker / Supabase setup).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agriloop_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO agriloop_runtime;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO agriloop_runtime;
    -- Deny direct writes on revision tables for runtime role; server migration/function owns updates.
    REVOKE INSERT, UPDATE, DELETE ON "catalog_revisions", "inbox_revisions" FROM agriloop_runtime;
  END IF;
END
$$;
