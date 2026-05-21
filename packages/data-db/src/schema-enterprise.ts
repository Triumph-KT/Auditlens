import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  boolean,
  index,
  integer,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const assetStatusEnum = pgEnum("asset_status", [
  "available",
  "checked_out",
  "reserved",
  "maintenance",
  "retired",
]);

export const recordSourceEnum = pgEnum("record_source", [
  "local",
  "alma",
  "csv_import",
  "rest_api",
  "manual",
  "oidc",
]);

export const reservationStatusEnum = pgEnum("reservation_status", [
  "pending",
  "confirmed",
  "checked_out",
  "cancelled",
  "completed",
  "no_show",
]);

export const integrationTypeEnum = pgEnum("integration_type", [
  "alma",
  "koha",
  "sierra",
  "generic_rest",
  "csv",
  "oidc_patron",
]);

export const registrationStatusEnum = pgEnum("registration_status", [
  "pending",
  "approved",
  "rejected",
]);

export const borrowerRequestStatusEnum = pgEnum("borrower_request_status", [
  "pending",
  "approved",
  "rejected",
]);

export const tenantRegistry = pgTable(
  "tenant_registry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientSlug: varchar("client_slug", { length: 64 }).notNull().unique(),
    clientName: varchar("client_name", { length: 256 }).notNull(),
    jwtSecret: text("jwt_secret").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("tenant_registry_slug_idx").on(t.clientSlug)]
);

export const borrowerRequests = pgTable(
  "borrower_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull(),
    displayName: varchar("display_name", { length: 256 }).notNull(),
    email: varchar("email", { length: 320 }),
    department: varchar("department", { length: 128 }),
    status: borrowerRequestStatusEnum("status").notNull().default("pending"),
    requestedBy: varchar("requested_by", { length: 320 }).notNull(),
    requestedByName: varchar("requested_by_name", { length: 256 }),
    reviewedBy: varchar("reviewed_by", { length: 320 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNotes: text("review_notes"),
    mergeIntoBorrowerId: varchar("merge_into_borrower_id", { length: 64 }),
    createdBorrowerId: varchar("created_borrower_id", { length: 64 }),
    notifyEmailSentAt: timestamp("notify_email_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("borrower_requests_status_idx").on(t.status, t.createdAt)]
);

export const itemFamilies = pgTable(
  "item_families",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyCode: varchar("family_code", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 256 }).notNull(),
    description: text("description"),
    defaultLoanDays: integer("default_loan_days").notNull().default(3),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("item_families_code_idx").on(t.familyCode)]
);

export const familyComponents = pgTable(
  "family_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => itemFamilies.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 256 }).notNull(),
    required: boolean("required").notNull().default(true),
    sortOrder: varchar("sort_order", { length: 8 }).notNull().default("0"),
  },
  (t) => [index("family_components_family_idx").on(t.familyId)]
);

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetTag: varchar("asset_tag", { length: 64 }).notNull().unique(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => itemFamilies.id),
    serialNumber: varchar("serial_number", { length: 128 }),
    unitLabel: varchar("unit_label", { length: 256 }),
    status: assetStatusEnum("status").notNull().default("available"),
    externalId: varchar("external_id", { length: 128 }),
    source: recordSourceEnum("source").notNull().default("local"),
    legacyKitId: varchar("legacy_kit_id", { length: 64 }),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("assets_asset_tag_idx").on(t.assetTag),
    index("assets_family_idx").on(t.familyId),
    index("assets_status_idx").on(t.status),
  ]
);

export const integrationConfigs = pgTable("integration_configs", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 128 }).notNull(),
  integrationType: integrationTypeEnum("integration_type").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  configJson: text("config_json").notNull(),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  integrationId: uuid("integration_id")
    .notNull()
    .references(() => integrationConfigs.id, { onDelete: "cascade" }),
  entityType: varchar("entity_type", { length: 32 }).notNull(),
  recordsProcessed: integer("records_processed").notNull().default(0),
  recordsCreated: integer("records_created").notNull().default(0),
  recordsUpdated: integer("records_updated").notNull().default(0),
  status: varchar("status", { length: 32 }).notNull(),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const pendingRegistrations = pgTable(
  "pending_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scannedTag: varchar("scanned_tag", { length: 64 }).notNull(),
    proposedFamilyCode: varchar("proposed_family_code", { length: 64 }),
    proposedName: varchar("proposed_name", { length: 256 }),
    proposedSerial: varchar("proposed_serial", { length: 128 }),
    status: registrationStatusEnum("status").notNull().default("pending"),
    requestedBy: varchar("requested_by", { length: 320 }).notNull(),
    reviewedBy: varchar("reviewed_by", { length: 320 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAssetTag: varchar("created_asset_tag", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("pending_registrations_status_idx").on(t.status, t.createdAt)]
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetTag: varchar("asset_tag", { length: 64 }).notNull(),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull(),
    borrowerName: varchar("borrower_name", { length: 256 }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: reservationStatusEnum("status").notNull().default("confirmed"),
    externalRef: varchar("external_ref", { length: 128 }),
    source: recordSourceEnum("source").notNull().default("manual"),
    notes: text("notes"),
    createdBy: varchar("created_by", { length: 320 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("reservations_asset_starts_idx").on(t.assetTag, t.startsAt),
    index("reservations_borrower_idx").on(t.borrowerId, t.startsAt),
  ]
);

export const activeLoans = pgTable(
  "active_loans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetTag: varchar("asset_tag", { length: 64 }).notNull().unique(),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull(),
    borrowerName: varchar("borrower_name", { length: 256 }),
    checkoutRecordId: uuid("checkout_record_id"),
    checkedOutAt: timestamp("checked_out_at", { withTimezone: true }).notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    extensionCount: integer("extension_count").notNull().default(0),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("active_loans_borrower_idx").on(t.borrowerId),
    index("active_loans_due_idx").on(t.dueAt),
  ]
);

export const loanExtensions = pgTable("loan_extensions", {
  id: uuid("id").primaryKey().defaultRandom(),
  loanId: uuid("loan_id")
    .notNull()
    .references(() => activeLoans.id, { onDelete: "cascade" }),
  previousDueAt: timestamp("previous_due_at", { withTimezone: true }).notNull(),
  newDueAt: timestamp("new_due_at", { withTimezone: true }).notNull(),
  extendedBy: varchar("extended_by", { length: 320 }).notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const itemFamiliesRelations = relations(itemFamilies, ({ many }) => ({
  components: many(familyComponents),
  assets: many(assets),
}));

export const familyComponentsRelations = relations(familyComponents, ({ one }) => ({
  family: one(itemFamilies, {
    fields: [familyComponents.familyId],
    references: [itemFamilies.id],
  }),
}));

export const assetsRelations = relations(assets, ({ one }) => ({
  family: one(itemFamilies, {
    fields: [assets.familyId],
    references: [itemFamilies.id],
  }),
}));
