import { eq } from "drizzle-orm";
import {
  encryptSecret,
  generateJwtSecret,
  hashPassword,
  hashForStorage,
} from "@auditlens/auth";
import { clients, users, platformAdmins } from "@auditlens/control-db";
import { createControlDb } from "@auditlens/control-db";
import { env } from "./env.js";

const DEMO_JWT_SECRET =
  process.env.DEMO_DATA_PLANE_JWT_SECRET ??
  "demo-university-data-plane-jwt-secret-min-32-characters-long";

async function seed() {
  const db = createControlDb(env.databaseUrl);

  const existing = await db.select().from(clients).limit(1);
  if (existing.length > 0) {
    console.log("Control plane already seeded");
    return;
  }

  const encrypted = encryptSecret(DEMO_JWT_SECRET, env.encryptionKey);

  const [demoClient] = await db
    .insert(clients)
    .values({
      clientName: "Demo University Media Center",
      slug: "demo-university",
      subscriptionStatus: "active",
      dataPlaneEndpoint:
        process.env.DEMO_DATA_PLANE_ENDPOINT ?? "http://localhost:4002",
      dataPlaneJwtSecretEncrypted: encrypted,
    })
    .returning();

  if (!demoClient) throw new Error("Failed to create demo client");

  const password = await hashPassword("AuditLens2025!");

  const demoUsers = [
    {
      email: "supervisor@demo.edu",
      displayName: "Alex Supervisor",
      tier: "supervisor" as const,
      staffBarcodeId: null,
    },
    {
      email: "itadmin@demo.edu",
      displayName: "Jordan IT Admin",
      tier: "it_admin" as const,
      staffBarcodeId: null,
    },
    {
      email: "assistant@demo.edu",
      displayName: "Sam Assistant",
      tier: "assistant" as const,
      staffBarcodeId: "STAFF-SAM-001",
    },
    {
      email: "assistant2@demo.edu",
      displayName: "Riley Assistant",
      tier: "assistant" as const,
      staffBarcodeId: "STAFF-RILEY-002",
    },
  ];

  for (const u of demoUsers) {
    await db.insert(users).values({
      clientId: demoClient.id,
      email: u.email,
      passwordHash: password,
      displayName: u.displayName,
      tier: u.tier,
      staffBarcodeId: u.staffBarcodeId,
    });
  }

  await db.insert(platformAdmins).values({
    email: "platform@auditlens.io",
    passwordHash: password,
    displayName: "Platform Operator",
  });

  console.log("Control plane seeded:");
  console.log("  Client:", demoClient.clientName);
  console.log("  Data plane endpoint:", demoClient.dataPlaneEndpoint);
  console.log("  Demo JWT secret hash:", hashForStorage(DEMO_JWT_SECRET));
  console.log("  Login password (all users): AuditLens2025!");
  console.log("  supervisor@demo.edu | itadmin@demo.edu | assistant@demo.edu");
}

seed().catch(console.error);
