CREATE TYPE "public"."borrower_request_status" AS ENUM('pending', 'approved', 'rejected');

CREATE TABLE IF NOT EXISTS "tenant_registry" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_slug" varchar(64) NOT NULL UNIQUE,
  "client_name" varchar(256) NOT NULL,
  "jwt_secret" text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "borrower_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "borrower_id" varchar(64) NOT NULL,
  "display_name" varchar(256) NOT NULL,
  "email" varchar(320),
  "department" varchar(128),
  "status" "borrower_request_status" DEFAULT 'pending' NOT NULL,
  "requested_by" varchar(320) NOT NULL,
  "requested_by_name" varchar(256),
  "reviewed_by" varchar(320),
  "reviewed_at" timestamp with time zone,
  "review_notes" text,
  "merge_into_borrower_id" varchar(64),
  "created_borrower_id" varchar(64),
  "notify_email_sent_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "borrower_requests_status_idx" ON "borrower_requests" ("status", "created_at");
