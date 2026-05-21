import { reportTransactionSchema } from "@auditlens/shared";

const controlPlaneUrl =
  process.env.CONTROL_PLANE_URL ?? "http://localhost:4001";
const internalKey =
  process.env.DATA_PLANE_INTERNAL_KEY ?? "dev-data-plane-internal-key";

export async function reportTransactionEvent(input: {
  clientSlug: string;
  eventType:
    | "audit_checkout"
    | "audit_checkin"
    | "audit_blocked"
    | "loan_extended"
    | "borrower_request_submitted"
    | "borrower_request_approved";
  staffUserId?: string;
  borrowerId?: string;
  assetTag?: string;
  auditType?: "checkout" | "checkin";
  metadata?: Record<string, unknown>;
}) {
  try {
    await fetch(`${controlPlaneUrl}/transactions/report`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify(input),
    });
  } catch (e) {
    console.warn("Transaction report failed:", e);
  }
}
