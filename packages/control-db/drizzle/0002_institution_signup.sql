CREATE TYPE "public"."transaction_event_type" AS ENUM(
  'audit_checkout',
  'audit_checkin',
  'audit_blocked',
  'loan_extended',
  'borrower_request_submitted',
  'borrower_request_approved'
);

CREATE TABLE IF NOT EXISTS "transaction_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "event_type" "transaction_event_type" NOT NULL,
  "staff_user_id" uuid,
  "borrower_id_hash" varchar(64),
  "asset_tag" varchar(64),
  "audit_type" varchar(16),
  "metadata" text,
  "occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "transaction_events_client_occurred_idx" ON "transaction_events" ("client_id", "occurred_at");

ALTER TABLE "clients" ADD COLUMN IF NOT EXISTS "contact_email" varchar(320);
