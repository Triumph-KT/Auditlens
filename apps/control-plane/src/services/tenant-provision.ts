import { eq } from "drizzle-orm";
import {
  encryptSecret,
  generateJwtSecret,
  hashPassword,
} from "@auditlens/auth";
import { clients, users } from "@auditlens/control-db";
import type { createControlDb } from "@auditlens/control-db";
import { env } from "../env.js";

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function registerInstitution(
  db: ReturnType<typeof createControlDb>,
  input: {
    institutionName: string;
    slug?: string;
    contactEmail: string;
    staff: {
      email: string;
      displayName: string;
      tier: "supervisor" | "it_admin";
      institutionalId?: string;
      password: string;
    }[];
  }
) {
  const slug = input.slug ?? slugify(input.institutionName);
  const existing = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.slug, slug))
    .limit(1);
  if (existing.length > 0) {
    return { error: "Institution slug already taken", status: 409 as const };
  }

  const jwtSecret = generateJwtSecret();
  const encrypted = encryptSecret(jwtSecret, env.encryptionKey);
  const dataPlaneEndpoint =
    process.env.DEFAULT_DATA_PLANE_URL ??
    process.env.DEMO_DATA_PLANE_ENDPOINT ??
    "http://localhost:4002";

  const [client] = await db
    .insert(clients)
    .values({
      clientName: input.institutionName,
      slug,
      contactEmail: input.contactEmail,
      dataPlaneEndpoint,
      dataPlaneJwtSecretEncrypted: encrypted,
      subscriptionStatus: "trial",
    })
    .returning();

  if (!client) return { error: "Failed to create institution", status: 500 as const };

  const createdUsers = [];
  for (const s of input.staff) {
    const passwordHash = await hashPassword(s.password);
    const [u] = await db
      .insert(users)
      .values({
        clientId: client.id,
        email: s.email.toLowerCase(),
        passwordHash,
        displayName: s.displayName,
        tier: s.tier,
        staffBarcodeId: s.institutionalId ?? null,
      })
      .returning({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        tier: users.tier,
        staffBarcodeId: users.staffBarcodeId,
      });
    if (u) createdUsers.push(u);
  }

  const internalKey = process.env.DATA_PLANE_INTERNAL_KEY ?? "dev-data-plane-internal-key";
  try {
    await fetch(`${dataPlaneEndpoint}/internal/register-tenant`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify({
        clientSlug: slug,
        clientName: input.institutionName,
        jwtSecret,
      }),
    });
  } catch (e) {
    console.warn("Data plane tenant registration failed (non-fatal):", e);
  }

  return {
    client: {
      id: client.id,
      slug: client.slug,
      clientName: client.clientName,
      dataPlaneEndpoint: client.dataPlaneEndpoint,
    },
    users: createdUsers,
    loginHint: `Sign in at /login with institution code: ${slug}`,
  };
}
