import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  boolean,
  index,
  jsonb,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const auditTypeEnum = pgEnum("audit_type", ["checkout", "checkin"]);

export const componentStatusEnum = pgEnum("component_status", [
  "intact",
  "missing",
  "damaged",
]);

export const alertSeverityEnum = pgEnum("alert_severity", [
  "info",
  "warning",
  "critical",
]);

export const alertStatusEnum = pgEnum("alert_status", [
  "open",
  "acknowledged",
  "resolved",
]);

export const borrowers = pgTable(
  "borrowers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull().unique(),
    displayName: varchar("display_name", { length: 256 }).notNull(),
    email: varchar("email", { length: 320 }),
    department: varchar("department", { length: 128 }),
    externalId: varchar("external_id", { length: 128 }),
    source: varchar("source", { length: 32 }).notNull().default("local"),
    institutionalEmail: varchar("institutional_email", { length: 320 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("borrowers_borrower_id_idx").on(t.borrowerId)]
);

export const kits = pgTable(
  "kits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: varchar("kit_id", { length: 64 }).notNull().unique(),
    kitName: varchar("kit_name", { length: 256 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("kits_kit_id_idx").on(t.kitId)]
);

export const kitComponents = pgTable(
  "kit_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kits.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 256 }).notNull(),
    required: boolean("required").notNull().default(true),
    sortOrder: varchar("sort_order", { length: 8 }).notNull().default("0"),
  },
  (t) => [index("kit_components_kit_idx").on(t.kitId)]
);

export const auditRecords = pgTable(
  "audit_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    auditType: auditTypeEnum("audit_type").notNull(),
    staffId: varchar("staff_id", { length: 64 }).notNull(),
    staffName: varchar("staff_name", { length: 256 }),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull(),
    borrowerName: varchar("borrower_name", { length: 256 }),
    kitId: varchar("kit_id", { length: 64 }).notNull(),
    assetTag: varchar("asset_tag", { length: 64 }),
    kitName: varchar("kit_name", { length: 256 }).notNull(),
    notes: text("notes"),
    hasIssues: boolean("has_issues").notNull().default(false),
    blockedCheckout: boolean("blocked_checkout").notNull().default(false),
    submittedByUserId: varchar("submitted_by_user_id", { length: 64 }).notNull(),
    submittedByEmail: varchar("submitted_by_email", { length: 320 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_records_kit_created_idx").on(t.kitId, t.createdAt),
    index("audit_records_borrower_created_idx").on(
      t.borrowerId,
      t.createdAt
    ),
    index("audit_records_staff_created_idx").on(t.staffId, t.createdAt),
    index("audit_records_type_created_idx").on(t.auditType, t.createdAt),
  ]
);

export const checkedComponents = pgTable(
  "checked_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recordId: uuid("record_id")
      .notNull()
      .references(() => auditRecords.id, { onDelete: "cascade" }),
    componentId: varchar("component_id", { length: 64 }).notNull(),
    componentName: varchar("component_name", { length: 256 }).notNull(),
    status: componentStatusEnum("status").notNull(),
    notes: text("notes"),
  },
  (t) => [index("checked_components_record_idx").on(t.recordId)]
);

export const supervisorAlerts = pgTable(
  "supervisor_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recordId: uuid("record_id")
      .notNull()
      .references(() => auditRecords.id, { onDelete: "cascade" }),
    severity: alertSeverityEnum("severity").notNull(),
    status: alertStatusEnum("status").notNull().default("open"),
    title: varchar("title", { length: 512 }).notNull(),
    message: text("message").notNull(),
    kitId: varchar("kit_id", { length: 64 }).notNull(),
    borrowerId: varchar("borrower_id", { length: 64 }).notNull(),
    acknowledgedBy: varchar("acknowledged_by", { length: 320 }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("supervisor_alerts_status_idx").on(t.status, t.createdAt),
  ]
);

export const custodyChain = pgTable(
  "custody_chain",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: varchar("kit_id", { length: 64 }).notNull(),
    assetTag: varchar("asset_tag", { length: 64 }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    loanStartedAt: timestamp("loan_started_at", { withTimezone: true }),
    checkoutRecordId: uuid("checkout_record_id").references(
      () => auditRecords.id
    ),
    checkinRecordId: uuid("checkin_record_id").references(
      () => auditRecords.id
    ),
    currentBorrowerId: varchar("current_borrower_id", { length: 64 }),
    isOut: boolean("is_out").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("custody_chain_kit_idx").on(t.kitId)]
);

export const dataPlaneConfig = pgTable("data_plane_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: varchar("client_id", { length: 64 }).notNull().unique(),
  clientName: varchar("client_name", { length: 256 }).notNull(),
  jwtSecretHash: text("jwt_secret_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const kitsRelations = relations(kits, ({ many }) => ({
  components: many(kitComponents),
}));

export const kitComponentsRelations = relations(kitComponents, ({ one }) => ({
  kit: one(kits, { fields: [kitComponents.kitId], references: [kits.id] }),
}));

export const auditRecordsRelations = relations(auditRecords, ({ many }) => ({
  checkedComponents: many(checkedComponents),
  alerts: many(supervisorAlerts),
}));
