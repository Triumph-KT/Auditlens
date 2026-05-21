import { eq } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import {
  itemFamilies,
  familyComponents,
  assets,
  integrationConfigs,
  reservations,
} from "@auditlens/data-db";

const FAMILIES = [
  {
    familyCode: "FAM-CANON-C300",
    name: "Canon C300 Kit Family",
    defaultLoanDays: 3,
    components: [
      "Canon C300 Mark III Body",
      "24-70mm Lens",
      "V-Mount Battery (x2)",
      "CFexpress Card 512GB",
      "Top Handle",
      "XLR Handle Unit",
      "Lens Cap",
      "Pelican Case",
    ],
    units: [
      { tag: "KIT-CAM-A01", serial: "SN-C300-001", label: "Canon C300 Unit A" },
      { tag: "KIT-CAM-A02", serial: "SN-C300-002", label: "Canon C300 Unit B" },
    ],
  },
  {
    familyCode: "FAM-AUDIO-FIELD",
    name: "Field Audio Kit Family",
    defaultLoanDays: 2,
    components: [
      "Zoom F6 Recorder",
      "Shotgun Mic",
      "Windscreen",
      "XLR Cable 25ft",
      "Headphones",
      "AA Battery Pack",
      "Soft Case",
    ],
    units: [
      { tag: "KIT-AUDIO-B02", serial: "SN-AUD-002", label: "Field Audio Unit B" },
    ],
  },
  {
    familyCode: "FAM-LED-INTERVIEW",
    name: "LED Interview Kit Family",
    defaultLoanDays: 2,
    components: [
      "Aputure 300d II",
      "Light Stand",
      "Softbox",
      "Power Cable",
      "Sandbag",
      "Carrying Bag",
    ],
    units: [
      { tag: "KIT-LIGHT-C03", serial: "SN-LED-003", label: "LED Interview Unit C" },
    ],
  },
];

export async function seedEnterprise(db: DataDatabase) {
  const [existingFamily] = await db.select().from(itemFamilies).limit(1);
  if (existingFamily) {
    console.log("Enterprise seed already applied");
    return;
  }

  for (const fam of FAMILIES) {
    const [family] = await db
      .insert(itemFamilies)
      .values({
        familyCode: fam.familyCode,
        name: fam.name,
        defaultLoanDays: fam.defaultLoanDays,
        description: `${fam.name} — shared checklist, unique units`,
      })
      .returning();

    if (!family) continue;

    await db.insert(familyComponents).values(
      fam.components.map((name, i) => ({
        familyId: family.id,
        name,
        required: true,
        sortOrder: String(i),
      }))
    );

    for (const unit of fam.units) {
      const [exists] = await db
        .select()
        .from(assets)
        .where(eq(assets.assetTag, unit.tag))
        .limit(1);
      if (exists) continue;

      await db.insert(assets).values({
        assetTag: unit.tag,
        familyId: family.id,
        serialNumber: unit.serial,
        unitLabel: unit.label,
        source: "local",
        legacyKitId: unit.tag,
      });
    }
  }

  const [intExists] = await db.select().from(integrationConfigs).limit(1);
  if (!intExists) {
    await db.insert(integrationConfigs).values({
      name: "Alma / ILS Catalog",
      integrationType: "alma",
      isEnabled: true,
      configJson: JSON.stringify({
        mode: "demo",
        baseUrl: "https://api-eu.hosted.exlibrisgroup.com",
      }),
    });

    await db.insert(integrationConfigs).values({
      name: "University Patron Directory",
      integrationType: "oidc_patron",
      isEnabled: true,
      configJson: JSON.stringify({ mode: "demo" }),
    });
  }

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const weekAfter = new Date();
  weekAfter.setDate(weekAfter.getDate() + 10);

  await db.insert(reservations).values({
    assetTag: "KIT-CAM-A02",
    borrowerId: "U87654321",
    borrowerName: "Morgan Student",
    startsAt: nextWeek,
    endsAt: weekAfter,
    status: "confirmed",
    source: "manual",
    createdBy: "supervisor@demo.edu",
    notes: "Thesis shoot reservation",
  });

  console.log("Enterprise seed: families, assets, integrations, reservation");
}
