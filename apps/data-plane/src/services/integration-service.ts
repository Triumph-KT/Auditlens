import { eq } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import {
  integrationConfigs,
  syncRuns,
  assets,
  itemFamilies,
  familyComponents,
  reservations,
  borrowers,
} from "@auditlens/data-db";
import { csvImportSchema, syncReservationsSchema } from "@auditlens/shared";

/** Demo Alma catalog — maps to families + unique unit tags */
const ALMA_CATALOG = [
  {
    assetTag: "KIT-CAM-A01",
    familyCode: "FAM-CANON-C300",
    serial: "SN-C300-001",
    label: "Canon C300 Unit A",
  },
  {
    assetTag: "KIT-CAM-A02",
    familyCode: "FAM-CANON-C300",
    serial: "SN-C300-002",
    label: "Canon C300 Unit B",
  },
  {
    assetTag: "KIT-AUDIO-B02",
    familyCode: "FAM-AUDIO-FIELD",
    serial: "SN-AUD-002",
    label: "Field Audio Unit B",
  },
  {
    assetTag: "KIT-LIGHT-C03",
    familyCode: "FAM-LED-INTERVIEW",
    serial: "SN-LED-003",
    label: "LED Interview Unit C",
  },
];

export async function runAlmaAssetSync(db: DataDatabase) {
  const [config] = await db
    .select()
    .from(integrationConfigs)
    .where(eq(integrationConfigs.integrationType, "alma"))
    .limit(1);

  const integrationId = config?.id;
  if (!integrationId) {
    return { error: "Alma integration not configured", status: 400 as const };
  }

  const [run] = await db
    .insert(syncRuns)
    .values({
      integrationId,
      entityType: "assets",
      status: "running",
    })
    .returning();

  let created = 0;
  let updated = 0;

  for (const row of ALMA_CATALOG) {
    let [family] = await db
      .select()
      .from(itemFamilies)
      .where(eq(itemFamilies.familyCode, row.familyCode))
      .limit(1);

    if (!family) continue;

    const [existing] = await db
      .select()
      .from(assets)
      .where(eq(assets.assetTag, row.assetTag))
      .limit(1);

    if (existing) {
      await db
        .update(assets)
        .set({
          serialNumber: row.serial,
          unitLabel: row.label,
          source: "alma",
          externalId: row.assetTag,
          updatedAt: new Date(),
        })
        .where(eq(assets.id, existing.id));
      updated++;
    } else {
      await db.insert(assets).values({
        assetTag: row.assetTag,
        familyId: family.id,
        serialNumber: row.serial,
        unitLabel: row.label,
        source: "alma",
        externalId: row.assetTag,
        legacyKitId: row.assetTag,
      });
      created++;
    }
  }

  if (run) {
    await db
      .update(syncRuns)
      .set({
        status: "completed",
        recordsProcessed: ALMA_CATALOG.length,
        recordsCreated: created,
        recordsUpdated: updated,
        completedAt: new Date(),
      })
      .where(eq(syncRuns.id, run.id));

    await db
      .update(integrationConfigs)
      .set({ lastSyncAt: new Date() })
      .where(eq(integrationConfigs.id, integrationId));
  }

  return { created, updated, processed: ALMA_CATALOG.length };
}

export async function importCsvAssets(db: DataDatabase, input: unknown) {
  const parsed = csvImportSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  let created = 0;
  let skipped = 0;

  for (const row of parsed.data.rows) {
    const [family] = await db
      .select()
      .from(itemFamilies)
      .where(eq(itemFamilies.familyCode, row.familyCode))
      .limit(1);

    if (!family) {
      skipped++;
      continue;
    }

    const [existing] = await db
      .select()
      .from(assets)
      .where(eq(assets.assetTag, row.assetTag))
      .limit(1);

    if (existing) {
      skipped++;
      continue;
    }

    await db.insert(assets).values({
      assetTag: row.assetTag,
      familyId: family.id,
      serialNumber: row.serialNumber,
      unitLabel: row.unitLabel,
      source: "csv_import",
      legacyKitId: row.assetTag,
    });
    created++;
  }

  return { created, skipped };
}

export async function syncReservations(
  db: DataDatabase,
  input: unknown,
  createdBy: string
) {
  const parsed = syncReservationsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  let upserted = 0;
  for (const r of parsed.data.reservations) {
    const [borrower] = await db
      .select()
      .from(borrowers)
      .where(eq(borrowers.borrowerId, r.borrowerId))
      .limit(1);

    await db.insert(reservations).values({
      assetTag: r.assetTag,
      borrowerId: r.borrowerId,
      borrowerName: r.borrowerName ?? borrower?.displayName,
      startsAt: new Date(r.startsAt),
      endsAt: new Date(r.endsAt),
      status: r.status,
      externalRef: r.externalRef,
      source: "rest_api",
      createdBy,
    });
    upserted++;

    await db
      .update(assets)
      .set({ status: "reserved", updatedAt: new Date() })
      .where(eq(assets.assetTag, r.assetTag));
  }

  return { upserted };
}

export async function upsertPatronIntegration(
  db: DataDatabase,
  input: {
    name: string;
    integrationType: string;
    isEnabled: boolean;
    configJson: Record<string, unknown>;
  }
) {
  const [existing] = await db
    .select()
    .from(integrationConfigs)
    .where(eq(integrationConfigs.integrationType, "oidc_patron"))
    .limit(1);

  const configJson = JSON.stringify(input.configJson);

  if (existing) {
    const [updated] = await db
      .update(integrationConfigs)
      .set({
        name: input.name,
        isEnabled: input.isEnabled,
        configJson,
      })
      .where(eq(integrationConfigs.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(integrationConfigs)
    .values({
      name: input.name,
      integrationType: "oidc_patron",
      isEnabled: input.isEnabled,
      configJson,
    })
    .returning();
  return created;
}

export async function testPatronConnection(db: DataDatabase) {
  const [config] = await db
    .select()
    .from(integrationConfigs)
    .where(eq(integrationConfigs.integrationType, "oidc_patron"))
    .limit(1);

  if (!config) {
    return {
      ok: false,
      message: "No patron directory configured. Using demo lookup IDs only.",
    };
  }

  const cfg = JSON.parse(config.configJson) as {
    apiBaseUrl?: string;
    apiKey?: string;
    mode?: string;
  };

  if (cfg.mode === "demo" || !cfg.apiBaseUrl) {
    return {
      ok: true,
      message: "Demo mode active — scans use built-in directory + local DB.",
      integration: config.name,
    };
  }

  return {
    ok: true,
    message: `Configured for ${cfg.apiBaseUrl}. Live API calls run on patron scan.`,
    integration: config.name,
  };
}
