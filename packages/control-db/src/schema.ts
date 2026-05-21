import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  boolean,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "trial",
  "suspended",
  "cancelled",
]);

export const userTierEnum = pgEnum("user_tier", [
  "supervisor",
  "it_admin",
  "assistant",
]);

export const usageEventTypeEnum = pgEnum("usage_event_type", [
  "login",
  "logout",
  "audit_started",
  "audit_completed",
  "audit_blocked",
  "report_viewed",
  "export_requested",
]);

export const transactionEventTypeEnum = pgEnum("transaction_event_type", [
  "audit_checkout",
  "audit_checkin",
  "audit_blocked",
  "loan_extended",
  "borrower_request_submitted",
  "borrower_request_approved",
]);

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientName: varchar("client_name", { length: 256 }).notNull(),
    slug: varchar("slug", { length: 64 }).notNull().unique(),
    subscriptionStatus: subscriptionStatusEnum("subscription_status")
      .notNull()
      .default("trial"),
    dataPlaneEndpoint: text("data_plane_endpoint").notNull(),
    /** AES-256-GCM encrypted tenant JWT secret (CP signs DP tokens; never exposes audit data) */
    dataPlaneJwtSecretEncrypted: text("data_plane_jwt_secret_encrypted").notNull(),
    contactEmail: varchar("contact_email", { length: 320 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("clients_slug_idx").on(t.slug)]
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash"),
    externalSubjectId: varchar("external_subject_id", { length: 256 }),
    authProvider: varchar("auth_provider", { length: 32 }).notNull().default("local"),
    displayName: varchar("display_name", { length: 256 }).notNull(),
    tier: userTierEnum("tier").notNull(),
    staffBarcodeId: varchar("staff_barcode_id", { length: 64 }),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("users_client_email_idx").on(t.clientId, t.email),
    index("users_staff_barcode_idx").on(t.staffBarcodeId),
  ]
);

export const usageLogs = pgTable(
  "usage_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    eventType: usageEventTypeEnum("event_type").notNull(),
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("usage_logs_client_created_idx").on(t.clientId, t.createdAt),
  ]
);

export const transactionEvents = pgTable(
  "transaction_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    eventType: transactionEventTypeEnum("event_type").notNull(),
    staffUserId: uuid("staff_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    borrowerIdHash: varchar("borrower_id_hash", { length: 64 }),
    assetTag: varchar("asset_tag", { length: 64 }),
    auditType: varchar("audit_type", { length: 16 }),
    metadata: text("metadata"),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("transaction_events_client_occurred_idx").on(t.clientId, t.occurredAt)]
);

export const platformAdmins = pgTable("platform_admins", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: varchar("display_name", { length: 256 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const clientsRelations = relations(clients, ({ many }) => ({
  users: many(users),
  usageLogs: many(usageLogs),
}));

export const usersRelations = relations(users, ({ one }) => ({
  client: one(clients, {
    fields: [users.clientId],
    references: [clients.id],
  }),
}));
