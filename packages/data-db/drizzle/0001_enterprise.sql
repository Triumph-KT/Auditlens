-- Enterprise extensions: assets, integrations, reservations, loans

CREATE TYPE "public"."asset_status" AS ENUM('available', 'checked_out', 'reserved', 'maintenance', 'retired');
CREATE TYPE "public"."record_source" AS ENUM('local', 'alma', 'csv_import', 'rest_api', 'manual', 'oidc');
CREATE TYPE "public"."reservation_status" AS ENUM('pending', 'confirmed', 'checked_out', 'cancelled', 'completed', 'no_show');
CREATE TYPE "public"."integration_type" AS ENUM('alma', 'koha', 'sierra', 'generic_rest', 'csv', 'oidc_patron');
CREATE TYPE "public"."registration_status" AS ENUM('pending', 'approved', 'rejected');

ALTER TABLE "borrowers" ADD COLUMN IF NOT EXISTS "external_id" varchar(128);
ALTER TABLE "borrowers" ADD COLUMN IF NOT EXISTS "source" "record_source" DEFAULT 'local' NOT NULL;
ALTER TABLE "borrowers" ADD COLUMN IF NOT EXISTS "institutional_email" varchar(320);

CREATE TABLE IF NOT EXISTS "item_families" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "family_code" varchar(64) NOT NULL,
  "name" varchar(256) NOT NULL,
  "description" text,
  "default_loan_days" integer DEFAULT 3 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "item_families_family_code_unique" UNIQUE("family_code")
);

CREATE TABLE IF NOT EXISTS "family_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "family_id" uuid NOT NULL,
  "name" varchar(256) NOT NULL,
  "required" boolean DEFAULT true NOT NULL,
  "sort_order" varchar(8) DEFAULT '0' NOT NULL
);

CREATE TABLE IF NOT EXISTS "assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_tag" varchar(64) NOT NULL,
  "family_id" uuid NOT NULL,
  "serial_number" varchar(128),
  "unit_label" varchar(256),
  "status" "asset_status" DEFAULT 'available' NOT NULL,
  "external_id" varchar(128),
  "source" "record_source" DEFAULT 'local' NOT NULL,
  "legacy_kit_id" varchar(64),
  "notes" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "assets_asset_tag_unique" UNIQUE("asset_tag")
);

CREATE TABLE IF NOT EXISTS "integration_configs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(128) NOT NULL,
  "integration_type" "integration_type" NOT NULL,
  "is_enabled" boolean DEFAULT true NOT NULL,
  "config_json" text NOT NULL,
  "last_sync_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sync_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "integration_id" uuid NOT NULL,
  "entity_type" varchar(32) NOT NULL,
  "records_processed" integer DEFAULT 0 NOT NULL,
  "records_created" integer DEFAULT 0 NOT NULL,
  "records_updated" integer DEFAULT 0 NOT NULL,
  "status" varchar(32) NOT NULL,
  "error_message" text,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "pending_registrations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scanned_tag" varchar(64) NOT NULL,
  "proposed_family_code" varchar(64),
  "proposed_name" varchar(256),
  "proposed_serial" varchar(128),
  "status" "registration_status" DEFAULT 'pending' NOT NULL,
  "requested_by" varchar(320) NOT NULL,
  "reviewed_by" varchar(320),
  "reviewed_at" timestamp with time zone,
  "created_asset_tag" varchar(64),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_tag" varchar(64) NOT NULL,
  "borrower_id" varchar(64) NOT NULL,
  "borrower_name" varchar(256),
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone NOT NULL,
  "status" "reservation_status" DEFAULT 'confirmed' NOT NULL,
  "external_ref" varchar(128),
  "source" "record_source" DEFAULT 'manual' NOT NULL,
  "notes" text,
  "created_by" varchar(320),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "active_loans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_tag" varchar(64) NOT NULL,
  "borrower_id" varchar(64) NOT NULL,
  "borrower_name" varchar(256),
  "checkout_record_id" uuid,
  "checked_out_at" timestamp with time zone NOT NULL,
  "due_at" timestamp with time zone NOT NULL,
  "returned_at" timestamp with time zone,
  "extension_count" integer DEFAULT 0 NOT NULL,
  "reservation_id" uuid,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "active_loans_asset_tag_unique" UNIQUE("asset_tag")
);

CREATE TABLE IF NOT EXISTS "loan_extensions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "loan_id" uuid NOT NULL,
  "previous_due_at" timestamp with time zone NOT NULL,
  "new_due_at" timestamp with time zone NOT NULL,
  "extended_by" varchar(320) NOT NULL,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "audit_records" ADD COLUMN IF NOT EXISTS "asset_tag" varchar(64);
ALTER TABLE "custody_chain" ADD COLUMN IF NOT EXISTS "asset_tag" varchar(64);
ALTER TABLE "custody_chain" ADD COLUMN IF NOT EXISTS "due_at" timestamp with time zone;
ALTER TABLE "custody_chain" ADD COLUMN IF NOT EXISTS "loan_started_at" timestamp with time zone;

ALTER TABLE "family_components" ADD CONSTRAINT "family_components_family_id_item_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."item_families"("id") ON DELETE cascade;
ALTER TABLE "assets" ADD CONSTRAINT "assets_family_id_item_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."item_families"("id") ON DELETE restrict;
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_integration_id_integration_configs_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."integration_configs"("id") ON DELETE cascade;
ALTER TABLE "loan_extensions" ADD CONSTRAINT "loan_extensions_loan_id_active_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."active_loans"("id") ON DELETE cascade;
ALTER TABLE "active_loans" ADD CONSTRAINT "active_loans_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE set null;

CREATE INDEX IF NOT EXISTS "assets_asset_tag_idx" ON "assets" USING btree ("asset_tag");
CREATE INDEX IF NOT EXISTS "assets_family_idx" ON "assets" USING btree ("family_id");
CREATE INDEX IF NOT EXISTS "assets_status_idx" ON "assets" USING btree ("status");
CREATE INDEX IF NOT EXISTS "reservations_asset_starts_idx" ON "reservations" USING btree ("asset_tag","starts_at");
CREATE INDEX IF NOT EXISTS "reservations_borrower_idx" ON "reservations" USING btree ("borrower_id","starts_at");
CREATE INDEX IF NOT EXISTS "active_loans_borrower_idx" ON "active_loans" USING btree ("borrower_id");
CREATE INDEX IF NOT EXISTS "active_loans_due_idx" ON "active_loans" USING btree ("due_at");
CREATE INDEX IF NOT EXISTS "audit_records_asset_created_idx" ON "audit_records" USING btree ("asset_tag","created_at");
CREATE INDEX IF NOT EXISTS "pending_registrations_status_idx" ON "pending_registrations" USING btree ("status","created_at");
