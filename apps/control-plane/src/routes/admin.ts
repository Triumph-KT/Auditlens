import { Hono } from "hono";
import { eq } from "drizzle-orm";
import {
  encryptSecret,
  generateJwtSecret,
  hashPassword,
  hashForStorage,
} from "@auditlens/auth";
import { clients, users } from "@auditlens/control-db";
import { provisionClientSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { env } from "../env.js";

export const adminRoutes = new Hono();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

adminRoutes.post("/provision-client", async (c) => {
  const adminKey = c.req.header("X-Platform-Admin-Key");
  if (adminKey !== process.env.PLATFORM_ADMIN_KEY && adminKey !== "dev-platform-admin-key") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = provisionClientSchema.safeParse(await c.req.json());
  if (!body.success) {
    return c.json({ error: body.error.flatten() }, 400);
  }

  const jwtSecret = generateJwtSecret();
  const encrypted = encryptSecret(jwtSecret, env.encryptionKey);
  const slug = slugify(body.data.clientName);

  const [client] = await db
    .insert(clients)
    .values({
      clientName: body.data.clientName,
      slug,
      dataPlaneEndpoint: body.data.dataPlaneEndpoint,
      dataPlaneJwtSecretEncrypted: encrypted,
      subscriptionStatus: "active",
    })
    .returning();

  if (!client) return c.json({ error: "Provision failed" }, 500);

  const passwordHash = await hashPassword(body.data.adminPassword);

  const [adminUser] = await db
    .insert(users)
    .values({
      clientId: client.id,
      email: body.data.adminEmail.toLowerCase(),
      passwordHash,
      displayName: body.data.adminName,
      tier: "it_admin",
    })
    .returning();

  return c.json({
    client: {
      id: client.id,
      slug: client.slug,
      clientName: client.clientName,
      dataPlaneEndpoint: client.dataPlaneEndpoint,
    },
    adminUser: adminUser
      ? { id: adminUser.id, email: adminUser.email, tier: adminUser.tier }
      : null,
    /** Hand to client IT — configure on their data plane only */
    dataPlaneJwtSecret: jwtSecret,
    dataPlaneJwtSecretHash: hashForStorage(jwtSecret),
    instructions:
      "Store dataPlaneJwtSecret in the client data plane environment only. AuditLens control plane never reads audit data.",
  }, 201);
});

adminRoutes.get("/clients", async (c) => {
  const adminKey = c.req.header("X-Platform-Admin-Key");
  if (adminKey !== process.env.PLATFORM_ADMIN_KEY && adminKey !== "dev-platform-admin-key") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const list = await db
    .select({
      id: clients.id,
      clientName: clients.clientName,
      slug: clients.slug,
      subscriptionStatus: clients.subscriptionStatus,
      dataPlaneEndpoint: clients.dataPlaneEndpoint,
      isActive: clients.isActive,
      createdAt: clients.createdAt,
    })
    .from(clients);

  return c.json({ clients: list });
});
