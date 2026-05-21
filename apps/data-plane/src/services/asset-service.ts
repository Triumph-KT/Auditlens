import { eq, and, desc } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import {
  assets,
  itemFamilies,
  familyComponents,
  pendingRegistrations,
} from "@auditlens/data-db";
import {
  createAssetSchema,
  createFamilySchema,
  approveRegistrationSchema,
} from "@auditlens/shared";

export async function resolveAssetByTag(db: DataDatabase, assetTag: string) {
  const [row] = await db
    .select({
      asset: assets,
      family: itemFamilies,
    })
    .from(assets)
    .innerJoin(itemFamilies, eq(assets.familyId, itemFamilies.id))
    .where(
      and(eq(assets.assetTag, assetTag), eq(assets.isActive, true))
    )
    .limit(1);

  if (!row) return null;

  const components = await db
    .select()
    .from(familyComponents)
    .where(eq(familyComponents.familyId, row.family.id))
    .orderBy(familyComponents.sortOrder);

  return {
    asset: row.asset,
    family: row.family,
    components: components.map((c) => ({
      id: c.id,
      name: c.name,
      required: c.required,
    })),
    kitId: row.asset.legacyKitId ?? row.asset.assetTag,
    kitName: row.family.name,
  };
}

export async function registerAsset(
  db: DataDatabase,
  input: unknown,
  createdBy: string
) {
  const parsed = createAssetSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  const [family] = await db
    .select()
    .from(itemFamilies)
    .where(eq(itemFamilies.familyCode, parsed.data.familyCode))
    .limit(1);

  if (!family) {
    return { error: "Family not found", status: 404 as const };
  }

  const [asset] = await db
    .insert(assets)
    .values({
      assetTag: parsed.data.assetTag,
      familyId: family.id,
      serialNumber: parsed.data.serialNumber,
      unitLabel: parsed.data.unitLabel,
      externalId: parsed.data.externalId,
      source: "manual",
      legacyKitId: parsed.data.assetTag,
    })
    .returning();

  return { asset, family, status: 201 as const };
}

export async function createFamilyWithComponents(
  db: DataDatabase,
  input: unknown
) {
  const parsed = createFamilySchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  const [family] = await db
    .insert(itemFamilies)
    .values({
      familyCode: parsed.data.familyCode,
      name: parsed.data.name,
      description: parsed.data.description,
      defaultLoanDays: parsed.data.defaultLoanDays,
    })
    .returning();

  if (!family) return { error: "Failed", status: 500 as const };

  await db.insert(familyComponents).values(
    parsed.data.components.map((c, i) => ({
      familyId: family.id,
      name: c.name,
      required: c.required,
      sortOrder: String(i),
    }))
  );

  return { family, status: 201 as const };
}

export async function requestPendingRegistration(
  db: DataDatabase,
  scannedTag: string,
  requestedBy: string,
  meta?: { familyCode?: string; name?: string; serial?: string }
) {
  const [existing] = await db
    .select()
    .from(pendingRegistrations)
    .where(
      and(
        eq(pendingRegistrations.scannedTag, scannedTag),
        eq(pendingRegistrations.status, "pending")
      )
    )
    .limit(1);

  if (existing) return { registration: existing, status: 200 as const };

  const [reg] = await db
    .insert(pendingRegistrations)
    .values({
      scannedTag,
      proposedFamilyCode: meta?.familyCode,
      proposedName: meta?.name,
      proposedSerial: meta?.serial,
      requestedBy,
    })
    .returning();

  return { registration: reg, status: 201 as const };
}

export async function approveRegistration(
  db: DataDatabase,
  id: string,
  input: unknown,
  reviewedBy: string
) {
  const parsed = approveRegistrationSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  const [pending] = await db
    .select()
    .from(pendingRegistrations)
    .where(eq(pendingRegistrations.id, id))
    .limit(1);

  if (!pending || pending.status !== "pending") {
    return { error: "Registration not found", status: 404 as const };
  }

  const result = await registerAsset(
    db,
    {
      assetTag: pending.scannedTag,
      familyCode: parsed.data.familyCode,
      serialNumber: parsed.data.serialNumber ?? pending.proposedSerial ?? undefined,
      unitLabel: parsed.data.unitLabel ?? pending.proposedName ?? undefined,
    },
    reviewedBy
  );

  if ("error" in result) return result;

  await db
    .update(pendingRegistrations)
    .set({
      status: "approved",
      reviewedBy,
      reviewedAt: new Date(),
      createdAssetTag: pending.scannedTag,
    })
    .where(eq(pendingRegistrations.id, id));

  return { asset: result.asset, status: 200 as const };
}

export async function listAssets(
  db: DataDatabase,
  opts: { page: number; pageSize: number; status?: string }
) {
  const offset = (opts.page - 1) * opts.pageSize;
  let query = db
    .select({
      asset: assets,
      familyName: itemFamilies.name,
      familyCode: itemFamilies.familyCode,
    })
    .from(assets)
    .innerJoin(itemFamilies, eq(assets.familyId, itemFamilies.id))
    .$dynamic();

  if (opts.status) {
    query = query.where(
      eq(assets.status, opts.status as typeof assets.$inferSelect.status)
    );
  }

  const rows = await query
    .orderBy(desc(assets.updatedAt))
    .limit(opts.pageSize)
    .offset(offset);

  return { assets: rows, page: opts.page, pageSize: opts.pageSize };
}
