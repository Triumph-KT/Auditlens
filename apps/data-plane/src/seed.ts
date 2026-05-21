import { eq } from "drizzle-orm";
import { hashForStorage } from "@auditlens/auth";
import {
  borrowers,
  kits,
  kitComponents,
  custodyChain,
  dataPlaneConfig,
} from "@auditlens/data-db";
import { createDataDb } from "@auditlens/data-db";
import { seedEnterprise } from "./seed-enterprise-lib.js";
import { env } from "./env.js";

async function seed() {
  const db = createDataDb(env.databaseUrl);

  const existing = await db.select().from(kits).limit(1);
  if (existing.length > 0) {
    await seedEnterprise(db);
    console.log("Data plane base seed exists; enterprise extensions checked");
    return;
  }

  await db.insert(dataPlaneConfig).values({
    clientId: env.clientId,
    clientName: env.clientName,
    jwtSecretHash: hashForStorage(env.jwtSecret),
  });

  const borrowerData = [
    { borrowerId: "U12345678", displayName: "Taylor Student", department: "Film" },
    { borrowerId: "U87654321", displayName: "Morgan Student", department: "Journalism" },
    { borrowerId: "U11223344", displayName: "Casey Student", department: "Broadcast" },
  ];

  for (const b of borrowerData) {
    await db.insert(borrowers).values(b);
  }

  const kitDefinitions = [
    {
      kitId: "KIT-CAM-A01",
      kitName: "Canon C300 Kit A",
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
    },
    {
      kitId: "KIT-AUDIO-B02",
      kitName: "Field Audio Kit B",
      components: [
        "Zoom F6 Recorder",
        "Shotgun Mic",
        "Windscreen",
        "XLR Cable 25ft",
        "Headphones",
        "AA Battery Pack",
        "Soft Case",
      ],
    },
    {
      kitId: "KIT-LIGHT-C03",
      kitName: "LED Interview Kit C",
      components: [
        "Aputure 300d II",
        "Light Stand",
        "Softbox",
        "Power Cable",
        "Sandbag",
        "Carrying Bag",
      ],
    },
  ];

  for (const k of kitDefinitions) {
    const [kit] = await db
      .insert(kits)
      .values({
        kitId: k.kitId,
        kitName: k.kitName,
        description: `Standard ${k.kitName} checkout blueprint`,
      })
      .returning();

    if (!kit) continue;

    await db.insert(kitComponents).values(
      k.components.map((name, i) => ({
        kitId: kit.id,
        name,
        required: true,
        sortOrder: String(i),
      }))
    );

    await db.insert(custodyChain).values({
      kitId: k.kitId,
      isOut: false,
    });
  }

  await seedEnterprise(db);

  console.log("Data plane seeded:");
  console.log("  Borrowers:", borrowerData.map((b) => b.borrowerId).join(", "));
  console.log("  Institutional test ID: U99999999 (auto-sync from directory)");
  console.log("  Assets: KIT-CAM-A01, KIT-CAM-A02, KIT-AUDIO-B02, KIT-LIGHT-C03");
  console.log("  Scan staff: STAFF-SAM-001 or STAFF-RILEY-002");
}

seed().catch(console.error);
