CREATE TYPE "public"."auth_provider_type" AS ENUM('local', 'oidc', 'saml', 'ldap_proxy');

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "external_subject_id" varchar(256);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "auth_provider" "auth_provider_type" DEFAULT 'local' NOT NULL;
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

CREATE TABLE IF NOT EXISTS "client_auth_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "client_id" uuid NOT NULL,
  "provider_type" "auth_provider_type" NOT NULL,
  "name" varchar(128) NOT NULL,
  "is_enabled" boolean DEFAULT true NOT NULL,
  "config_encrypted" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "client_auth_providers" ADD CONSTRAINT "client_auth_providers_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade;
CREATE INDEX IF NOT EXISTS "users_external_subject_idx" ON "users" USING btree ("external_subject_id");
