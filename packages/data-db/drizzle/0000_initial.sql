CREATE TYPE "public"."audit_type" AS ENUM('checkout', 'checkin');
CREATE TYPE "public"."component_status" AS ENUM('intact', 'missing', 'damaged');
CREATE TYPE "public"."alert_severity" AS ENUM('info', 'warning', 'critical');
CREATE TYPE "public"."alert_status" AS ENUM('open', 'acknowledged', 'resolved');

CREATE TABLE IF NOT EXISTS "borrowers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "borrower_id" varchar(64) NOT NULL,
  "display_name" varchar(256) NOT NULL,
  "email" varchar(320),
  "department" varchar(128),
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "borrowers_borrower_id_unique" UNIQUE("borrower_id")
);

CREATE TABLE IF NOT EXISTS "kits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" varchar(64) NOT NULL,
  "kit_name" varchar(256) NOT NULL,
  "description" text,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kits_kit_id_unique" UNIQUE("kit_id")
);

CREATE TABLE IF NOT EXISTS "kit_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" uuid NOT NULL,
  "name" varchar(256) NOT NULL,
  "required" boolean DEFAULT true NOT NULL,
  "sort_order" varchar(8) DEFAULT '0' NOT NULL
);

CREATE TABLE IF NOT EXISTS "audit_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "audit_type" "audit_type" NOT NULL,
  "staff_id" varchar(64) NOT NULL,
  "staff_name" varchar(256),
  "borrower_id" varchar(64) NOT NULL,
  "borrower_name" varchar(256),
  "kit_id" varchar(64) NOT NULL,
  "kit_name" varchar(256) NOT NULL,
  "notes" text,
  "has_issues" boolean DEFAULT false NOT NULL,
  "blocked_checkout" boolean DEFAULT false NOT NULL,
  "submitted_by_user_id" varchar(64) NOT NULL,
  "submitted_by_email" varchar(320) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "checked_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "record_id" uuid NOT NULL,
  "component_id" varchar(64) NOT NULL,
  "component_name" varchar(256) NOT NULL,
  "status" "component_status" NOT NULL,
  "notes" text
);

CREATE TABLE IF NOT EXISTS "supervisor_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "record_id" uuid NOT NULL,
  "severity" "alert_severity" NOT NULL,
  "status" "alert_status" DEFAULT 'open' NOT NULL,
  "title" varchar(512) NOT NULL,
  "message" text NOT NULL,
  "kit_id" varchar(64) NOT NULL,
  "borrower_id" varchar(64) NOT NULL,
  "acknowledged_by" varchar(320),
  "acknowledged_at" timestamp with time zone,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "custody_chain" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" varchar(64) NOT NULL,
  "checkout_record_id" uuid,
  "checkin_record_id" uuid,
  "current_borrower_id" varchar(64),
  "is_out" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "data_plane_config" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_id" varchar(64) NOT NULL,
  "client_name" varchar(256) NOT NULL,
  "jwt_secret_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "data_plane_config_client_id_unique" UNIQUE("client_id")
);

ALTER TABLE "kit_components" ADD CONSTRAINT "kit_components_kit_id_kits_id_fk" FOREIGN KEY ("kit_id") REFERENCES "public"."kits"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "checked_components" ADD CONSTRAINT "checked_components_record_id_audit_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."audit_records"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "supervisor_alerts" ADD CONSTRAINT "supervisor_alerts_record_id_audit_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."audit_records"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "custody_chain" ADD CONSTRAINT "custody_chain_checkout_record_id_audit_records_id_fk" FOREIGN KEY ("checkout_record_id") REFERENCES "public"."audit_records"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "custody_chain" ADD CONSTRAINT "custody_chain_checkin_record_id_audit_records_id_fk" FOREIGN KEY ("checkin_record_id") REFERENCES "public"."audit_records"("id") ON DELETE no action ON UPDATE no action;

CREATE INDEX IF NOT EXISTS "borrowers_borrower_id_idx" ON "borrowers" USING btree ("borrower_id");
CREATE INDEX IF NOT EXISTS "kits_kit_id_idx" ON "kits" USING btree ("kit_id");
CREATE INDEX IF NOT EXISTS "kit_components_kit_idx" ON "kit_components" USING btree ("kit_id");
CREATE INDEX IF NOT EXISTS "audit_records_kit_created_idx" ON "audit_records" USING btree ("kit_id","created_at");
CREATE INDEX IF NOT EXISTS "audit_records_borrower_created_idx" ON "audit_records" USING btree ("borrower_id","created_at");
CREATE INDEX IF NOT EXISTS "audit_records_staff_created_idx" ON "audit_records" USING btree ("staff_id","created_at");
CREATE INDEX IF NOT EXISTS "audit_records_type_created_idx" ON "audit_records" USING btree ("audit_type","created_at");
CREATE INDEX IF NOT EXISTS "checked_components_record_idx" ON "checked_components" USING btree ("record_id");
CREATE INDEX IF NOT EXISTS "supervisor_alerts_status_idx" ON "supervisor_alerts" USING btree ("status","created_at");
CREATE INDEX IF NOT EXISTS "custody_chain_kit_idx" ON "custody_chain" USING btree ("kit_id");
