import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { clients } from "./schema.js";

export const authProviderTypeEnum = pgEnum("auth_provider_type", [
  "local",
  "oidc",
  "saml",
  "ldap_proxy",
]);

export const clientAuthProviders = pgTable("client_auth_providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  providerType: authProviderTypeEnum("provider_type").notNull(),
  name: varchar("name", { length: 128 }).notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  configEncrypted: text("config_encrypted").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const clientAuthProvidersRelations = relations(
  clientAuthProviders,
  ({ one }) => ({
    client: one(clients, {
      fields: [clientAuthProviders.clientId],
      references: [clients.id],
    }),
  })
);
