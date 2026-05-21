import { eq, and, desc } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import {
  auditRecords,
  borrowers,
  checkedComponents,
  custodyChain,
  supervisorAlerts,
  activeLoans,
  assets,
  reservations,
  itemFamilies,
} from "@auditlens/data-db";
import type { ComponentStatus, UserTier } from "@auditlens/shared";
import { createAuditSchema } from "@auditlens/shared";
import { resolveAssetByTag } from "./asset-service.js";

function addDays(d: Date, days: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export async function createAudit(
  db: DataDatabase,
  input: unknown,
  submittedBy: { userId: string; email: string; tier: UserTier }
) {
  const parsed = createAuditSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  const data = parsed.data;

  const [borrower] = await db
    .select()
    .from(borrowers)
    .where(
      and(eq(borrowers.borrowerId, data.borrowerId), eq(borrowers.isActive, true))
    )
    .limit(1);

  if (!borrower) {
    return { error: "Borrower not found", status: 404 as const };
  }

  const resolved = await resolveAssetByTag(db, data.assetTag);
  if (!resolved) {
    return {
      error: "Asset not registered",
      code: "ASSET_NOT_FOUND",
      status: 404 as const,
    };
  }

  const kitId = data.kitId ?? resolved.kitId;
  const components = resolved.components;
  const requiredIds = new Set(
    components.filter((c) => c.required).map((c) => c.id)
  );
  const submittedIds = new Set(data.components.map((c) => c.componentId));

  for (const reqId of requiredIds) {
    if (!submittedIds.has(reqId)) {
      return {
        error: "All required components must be checked",
        status: 400 as const,
      };
    }
  }

  const hasIssues = data.components.some((c) => c.status !== "intact");
  const hasDamage = data.components.some((c) => c.status === "damaged");
  const hasMissing = data.components.some((c) => c.status === "missing");

  if (data.auditType === "checkout" && (hasDamage || hasMissing)) {
    return {
      blocked: true,
      reason:
        "Checkout blocked: asset has missing or damaged components. Resolve before checkout.",
      hasIssues,
      status: 422 as const,
    };
  }

  const [activeLoan] = await db
    .select()
    .from(activeLoans)
    .where(
      and(
        eq(activeLoans.assetTag, data.assetTag),
        eq(activeLoans.isActive, true)
      )
    )
    .limit(1);

  if (data.auditType === "checkout" && activeLoan) {
    return {
      error: `Asset already on loan to ${activeLoan.borrowerId}`,
      status: 409 as const,
    };
  }

  if (data.auditType === "checkin" && !activeLoan) {
    return { error: "Asset is not currently checked out", status: 409 as const };
  }

  const now = new Date();
  const [family] = await db
    .select()
    .from(itemFamilies)
    .where(eq(itemFamilies.id, resolved.asset.familyId))
    .limit(1);

  const loanDays = family?.defaultLoanDays ?? 3;
  const dueAt = addDays(now, loanDays);

  const [record] = await db
    .insert(auditRecords)
    .values({
      auditType: data.auditType,
      staffId: data.staffId,
      borrowerId: data.borrowerId,
      borrowerName: borrower.displayName,
      kitId,
      assetTag: data.assetTag,
      kitName: resolved.kitName,
      notes: data.notes,
      hasIssues,
      blockedCheckout: false,
      submittedByUserId: submittedBy.userId,
      submittedByEmail: submittedBy.email,
    })
    .returning();

  if (!record) return { error: "Failed to create audit", status: 500 as const };

  await db.insert(checkedComponents).values(
    data.components.map((c) => ({
      recordId: record.id,
      componentId: c.componentId,
      componentName: c.componentName,
      status: c.status as ComponentStatus,
      notes: c.notes,
    }))
  );

  if (hasIssues) {
    const severity = hasDamage ? "critical" : "warning";
    const damaged = data.components.filter((c) => c.status === "damaged");
    const missing = data.components.filter((c) => c.status === "missing");
    await db.insert(supervisorAlerts).values({
      recordId: record.id,
      severity,
      title: `${data.auditType === "checkin" ? "Check-in" : "Check-out"}: ${resolved.kitName} (${data.assetTag})`,
      message: [
        damaged.length
          ? `Damaged: ${damaged.map((d) => d.componentName).join(", ")}`
          : null,
        missing.length
          ? `Missing: ${missing.map((m) => m.componentName).join(", ")}`
          : null,
      ]
        .filter(Boolean)
        .join(". "),
      kitId,
      borrowerId: data.borrowerId,
    });
  }

  const [custody] = await db
    .select()
    .from(custodyChain)
    .where(eq(custodyChain.kitId, kitId))
    .limit(1);

  if (data.auditType === "checkout") {
    const [reservation] = await db
      .select()
      .from(reservations)
      .where(
        and(
          eq(reservations.assetTag, data.assetTag),
          eq(reservations.borrowerId, data.borrowerId),
          eq(reservations.status, "confirmed")
        )
      )
      .limit(1);

    await db.insert(activeLoans).values({
      assetTag: data.assetTag,
      borrowerId: data.borrowerId,
      borrowerName: borrower.displayName,
      checkoutRecordId: record.id,
      checkedOutAt: now,
      dueAt,
      reservationId: reservation?.id ?? null,
      isActive: true,
    });

    await db
      .update(assets)
      .set({ status: "checked_out", updatedAt: now })
      .where(eq(assets.assetTag, data.assetTag));

    if (reservation) {
      await db
        .update(reservations)
        .set({ status: "checked_out", updatedAt: now })
        .where(eq(reservations.id, reservation.id));
    }

    if (custody) {
      await db
        .update(custodyChain)
        .set({
          isOut: true,
          assetTag: data.assetTag,
          currentBorrowerId: data.borrowerId,
          checkoutRecordId: record.id,
          checkinRecordId: null,
          dueAt,
          loanStartedAt: now,
          updatedAt: now,
        })
        .where(eq(custodyChain.kitId, kitId));
    } else {
      await db.insert(custodyChain).values({
        kitId,
        assetTag: data.assetTag,
        isOut: true,
        currentBorrowerId: data.borrowerId,
        checkoutRecordId: record.id,
        dueAt,
        loanStartedAt: now,
      });
    }
  } else {
    await db
      .update(activeLoans)
      .set({
        isActive: false,
        returnedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(activeLoans.assetTag, data.assetTag),
          eq(activeLoans.isActive, true)
        )
      );

    await db
      .update(assets)
      .set({ status: "available", updatedAt: now })
      .where(eq(assets.assetTag, data.assetTag));

    await db
      .update(custodyChain)
      .set({
        isOut: false,
        currentBorrowerId: null,
        checkinRecordId: record.id,
        dueAt: null,
        updatedAt: now,
      })
      .where(eq(custodyChain.kitId, kitId));
  }

  return { record, dueAt: data.auditType === "checkout" ? dueAt : null, status: 201 as const };
}

export async function getCustodyHistory(db: DataDatabase, kitOrAsset: string) {
  const records = await db
    .select()
    .from(auditRecords)
    .where(
      and(
        eq(auditRecords.assetTag, kitOrAsset)
      )
    )
    .orderBy(desc(auditRecords.createdAt))
    .limit(100);

  const fallbackRecords =
    records.length === 0
      ? await db
          .select()
          .from(auditRecords)
          .where(eq(auditRecords.kitId, kitOrAsset))
          .orderBy(desc(auditRecords.createdAt))
          .limit(100)
      : records;

  const [custody] = await db
    .select()
    .from(custodyChain)
    .where(eq(custodyChain.kitId, kitOrAsset))
    .limit(1);

  const [loan] = await db
    .select()
    .from(activeLoans)
    .where(eq(activeLoans.assetTag, kitOrAsset))
    .limit(1);

  return {
    records: fallbackRecords,
    custody: custody ?? null,
    activeLoan: loan ?? null,
  };
}
