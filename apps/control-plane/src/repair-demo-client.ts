import { eq } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "@auditlens/auth";
import { clients } from "@auditlens/control-db";
import { createControlDb } from "@auditlens/control-db";
import { env } from "./env.js";

const DEMO_SLUG = "demo-university";
const demoJwtSecret =
  process.env.DEMO_DATA_PLANE_JWT_SECRET ??
  "demo-university-data-plane-jwt-secret-min-32-characters-long";
const demoEndpoint =
  process.env.DEMO_DATA_PLANE_ENDPOINT ?? "http://localhost:4002";

/** Re-encrypt demo tenant secret when DB was seeded under a different encryption key. */
export async function repairDemoClient() {
  const db = createControlDb(env.databaseUrl);
  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.slug, DEMO_SLUG))
    .limit(1);

  if (!client) return;

  let needsRepair = false;
  try {
    decryptSecret(client.dataPlaneJwtSecretEncrypted, env.encryptionKey);
  } catch {
    needsRepair = true;
  }

  const endpointChanged = client.dataPlaneEndpoint !== demoEndpoint;
  if (!needsRepair && !endpointChanged) return;

  await db
    .update(clients)
    .set({
      dataPlaneJwtSecretEncrypted: encryptSecret(demoJwtSecret, env.encryptionKey),
      dataPlaneEndpoint: demoEndpoint,
    })
    .where(eq(clients.id, client.id));

  console.log(
    needsRepair
      ? "Repaired demo client data-plane JWT secret (encryption key mismatch)"
      : "Updated demo client data-plane endpoint"
  );
}

