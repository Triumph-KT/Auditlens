import { z } from "zod";
import {
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  AUDIT_TYPES,
  COMPONENT_STATUSES,
  USER_TIERS,
} from "./constants.js";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  clientSlug: z.string().min(2).max(64).optional(),
});

export const registerInstitutionSchema = z.object({
  institutionName: z.string().min(2).max(256),
  slug: z
    .string()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  contactEmail: z.string().email(),
  staff: z
    .array(
      z.object({
        email: z.string().email(),
        displayName: z.string().min(1).max(256),
        tier: z.enum(["supervisor", "it_admin"]),
        institutionalId: z.string().min(1).max(64).optional(),
        password: z.string().min(12),
      })
    )
    .min(1)
    .max(20),
});

export const updateBorrowerSchema = z.object({
  displayName: z.string().min(1).max(256).optional(),
  email: z.string().email().optional().nullable(),
  department: z.string().max(128).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const mergeBorrowerSchema = z.object({
  mergeIntoBorrowerId: z.string().min(1).max(64),
});

export const borrowerRequestSchema = z.object({
  borrowerId: z.string().min(1).max(64),
  displayName: z.string().min(1).max(256),
  email: z.string().email(),
  department: z.string().max(128).optional(),
  notes: z.string().max(1000).optional(),
});

export const reviewBorrowerRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reviewNotes: z.string().max(1000).optional(),
  mergeIntoBorrowerId: z.string().max(64).optional(),
});

export const patronIntegrationSchema = z.object({
  name: z.string().min(1).max(128),
  integrationType: z.enum([
    "alma",
    "koha",
    "sierra",
    "generic_rest",
    "csv",
    "oidc_patron",
  ]),
  isEnabled: z.boolean().default(true),
  configJson: z.record(z.unknown()),
});

export const borrowerCsvImportSchema = z.object({
  rows: z.array(
    z.object({
      borrowerId: z.string(),
      displayName: z.string(),
      email: z.string().email().optional(),
      department: z.string().optional(),
    })
  ),
});

export const exportOptionsSchema = z.object({
  includeBorrowers: z.boolean().default(true),
  includeAudits: z.boolean().default(true),
  includeAssets: z.boolean().default(true),
  includeReservations: z.boolean().default(true),
  anonymizeBorrowerNames: z.boolean().default(false),
});

export const registerTenantSchema = z.object({
  clientSlug: z.string().min(2).max(64),
  clientName: z.string().min(2).max(256),
  jwtSecret: z.string().min(32),
});

export const reportTransactionSchema = z.object({
  clientSlug: z.string().min(2).max(64),
  eventType: z.enum([
    "audit_checkout",
    "audit_checkin",
    "audit_blocked",
    "loan_extended",
    "borrower_request_submitted",
    "borrower_request_approved",
  ]),
  staffUserId: z.string().uuid().optional(),
  borrowerId: z.string().max(64).optional(),
  assetTag: z.string().max(64).optional(),
  auditType: z.enum(["checkout", "checkin"]).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const createAuditSchema = z.object({
  auditType: z.enum(AUDIT_TYPES),
  staffId: z.string().min(1).max(64),
  borrowerId: z.string().min(1).max(64),
  /** Primary scan target — unique physical unit */
  assetTag: z.string().min(1).max(64),
  /** Legacy kit barcode; derived from asset if omitted */
  kitId: z.string().min(1).max(64).optional(),
  notes: z.string().max(2000).optional(),
  components: z
    .array(
      z.object({
        componentId: z.string(),
        componentName: z.string(),
        status: z.enum(COMPONENT_STATUSES),
        notes: z.string().max(500).optional(),
      })
    )
    .min(1),
});

export const createKitSchema = z.object({
  kitId: z.string().min(1).max(64),
  kitName: z.string().min(1).max(256),
  description: z.string().max(1000).optional(),
  components: z
    .array(
      z.object({
        name: z.string().min(1),
        required: z.boolean().default(true),
      })
    )
    .min(1),
});

export const createBorrowerSchema = z.object({
  borrowerId: z.string().min(1).max(64),
  displayName: z.string().min(1).max(256),
  email: z.string().email().optional(),
  department: z.string().max(128).optional(),
});

export const createAssetSchema = z.object({
  assetTag: z.string().min(1).max(64),
  familyCode: z.string().min(1).max(64),
  serialNumber: z.string().max(128).optional(),
  unitLabel: z.string().max(256).optional(),
  externalId: z.string().max(128).optional(),
  notes: z.string().max(1000).optional(),
});

export const createFamilySchema = z.object({
  familyCode: z.string().min(1).max(64),
  name: z.string().min(1).max(256),
  description: z.string().max(1000).optional(),
  defaultLoanDays: z.number().int().min(1).max(365).default(3),
  components: z
    .array(
      z.object({
        name: z.string().min(1),
        required: z.boolean().default(true),
      })
    )
    .min(1),
});

export const createReservationSchema = z.object({
  assetTag: z.string().min(1).max(64),
  borrowerId: z.string().min(1).max(64),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  notes: z.string().max(500).optional(),
  externalRef: z.string().max(128).optional(),
});

export const extendLoanSchema = z.object({
  newDueAt: z.string().datetime(),
  reason: z.string().max(500).optional(),
});

export const approveRegistrationSchema = z.object({
  familyCode: z.string().min(1).max(64),
  unitLabel: z.string().max(256).optional(),
  serialNumber: z.string().max(128).optional(),
});

export const csvImportSchema = z.object({
  rows: z.array(
    z.object({
      assetTag: z.string(),
      familyCode: z.string(),
      serialNumber: z.string().optional(),
      unitLabel: z.string().optional(),
    })
  ),
});

export const syncReservationsSchema = z.object({
  reservations: z.array(
    z.object({
      assetTag: z.string(),
      borrowerId: z.string(),
      borrowerName: z.string().optional(),
      startsAt: z.string().datetime(),
      endsAt: z.string().datetime(),
      externalRef: z.string().optional(),
      status: z
        .enum([
          "pending",
          "confirmed",
          "checked_out",
          "cancelled",
          "completed",
          "no_show",
        ])
        .default("confirmed"),
    })
  ),
});

export const provisionClientSchema = z.object({
  clientName: z.string().min(2).max(256),
  dataPlaneEndpoint: z.string().url(),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(12),
  adminName: z.string().min(1).max(256),
});

export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12),
  displayName: z.string().min(1).max(256),
  tier: z.enum(USER_TIERS),
  staffBarcodeId: z.string().max(64).optional(),
});

/** Supervisors may only create these tiers */
export const supervisorCreatableTiers = ["supervisor", "assistant"] as const;

export const alertFilterSchema = z.object({
  status: z.enum(ALERT_STATUSES).optional(),
  severity: z.enum(ALERT_SEVERITIES).optional(),
});
