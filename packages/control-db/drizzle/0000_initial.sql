CREATE TYPE "public"."subscription_status" AS ENUM('active', 'trial', 'suspended', 'cancelled');
CREATE TYPE "public"."user_tier" AS ENUM('supervisor', 'it_admin', 'assistant');
CREATE TYPE "public"."usage_event_type" AS ENUM('login', 'logout', 'audit_started', 'audit_completed', 'audit_blocked', 'report_viewed', 'export_requested');

CREATE TABLE IF NOT EXISTS "clients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_name" varchar(256) NOT NULL,
  "slug" varchar(64) NOT NULL,
  "subscription_status" "subscription_status" DEFAULT 'trial' NOT NULL,
  "data_plane_endpoint" text NOT NULL,
  "data_plane_jwt_secret_encrypted" text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "clients_slug_unique" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_id" uuid NOT NULL,
  "email" varchar(320) NOT NULL,
  "password_hash" text NOT NULL,
  "display_name" varchar(256) NOT NULL,
  "tier" "user_tier" NOT NULL,
  "staff_barcode_id" varchar(64),
  "is_active" boolean DEFAULT true NOT NULL,
  "last_login_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "usage_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_id" uuid NOT NULL,
  "user_id" uuid,
  "event_type" "usage_event_type" NOT NULL,
  "metadata" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "platform_admins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" varchar(320) NOT NULL,
  "password_hash" text NOT NULL,
  "display_name" varchar(256) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "platform_admins_email_unique" UNIQUE("email")
);

ALTER TABLE "users" ADD CONSTRAINT "users_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "usage_logs" ADD CONSTRAINT "usage_logs_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "usage_logs" ADD CONSTRAINT "usage_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;

CREATE INDEX IF NOT EXISTS "clients_slug_idx" ON "clients" USING btree ("slug");
CREATE INDEX IF NOT EXISTS "users_client_email_idx" ON "users" USING btree ("client_id","email");
CREATE INDEX IF NOT EXISTS "users_staff_barcode_idx" ON "users" USING btree ("staff_barcode_id");
CREATE INDEX IF NOT EXISTS "usage_logs_client_created_idx" ON "usage_logs" USING btree ("client_id","created_at");
