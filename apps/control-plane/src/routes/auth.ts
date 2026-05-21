import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import {
  decryptSecret,
  encryptSecret,
  generateJwtSecret,
  hashPassword,
  signControlPlaneToken,
  signDataPlaneToken,
  verifyPassword,
} from "@auditlens/auth";
import { clients, users, usageLogs } from "@auditlens/control-db";
import { loginSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { env } from "../env.js";
import { requireAuth, type AppVariables } from "../middleware.js";

export const authRoutes = new Hono<{ Variables: AppVariables }>();

authRoutes.post("/login", async (c) => {
  const body = loginSchema.safeParse(await c.req.json());
  if (!body.success) {
    return c.json({ error: "Invalid credentials", details: body.error.flatten() }, 400);
  }

  const email = body.data.email.toLowerCase();

  let user:
    | (typeof users.$inferSelect)
    | undefined;

  if (body.data.clientSlug) {
    const [row] = await db
      .select({ user: users })
      .from(users)
      .innerJoin(clients, eq(users.clientId, clients.id))
      .where(
        and(
          eq(users.email, email),
          eq(users.isActive, true),
          eq(clients.slug, body.data.clientSlug),
          eq(clients.isActive, true)
        )
      )
      .limit(1);
    user = row?.user;
  } else {
    const [u] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email), eq(users.isActive, true)))
      .limit(1);
    if (u) {
      const [client] = await db
        .select()
        .from(clients)
        .where(and(eq(clients.id, u.clientId), eq(clients.isActive, true)))
        .limit(1);
      if (client) user = u;
    }
  }

  if (!user || !user.passwordHash) {
    return c.json({ error: "Invalid email or password" }, 401);
  }
  if (!(await verifyPassword(body.data.password, user.passwordHash))) {
    return c.json({ error: "Invalid email or password" }, 401);
  }

  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, user.clientId), eq(clients.isActive, true)))
    .limit(1);

  if (!client || client.subscriptionStatus === "suspended" || client.subscriptionStatus === "cancelled") {
    return c.json({ error: "Account inactive or subscription suspended" }, 403);
  }

  const token = await signControlPlaneToken(
    {
      sub: user.id,
      email: user.email,
      clientId: client.id,
      clientName: client.clientName,
      tier: user.tier,
      dataPlaneEndpoint: client.dataPlaneEndpoint,
    },
    env.jwtSecret
  );

  await db.insert(usageLogs).values({
    clientId: client.id,
    userId: user.id,
    eventType: "login",
    metadata: JSON.stringify({ tier: user.tier }),
  });

  await db
    .update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, user.id));

  return c.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      tier: user.tier,
      staffBarcodeId: user.staffBarcodeId,
      clientId: client.id,
      clientName: client.clientName,
      dataPlaneEndpoint: client.dataPlaneEndpoint,
      subscriptionStatus: client.subscriptionStatus,
    },
  });
});

authRoutes.post("/data-plane-token", requireAuth, async (c) => {
  const cpUser = c.get("user");

  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.id, cpUser.clientId))
    .limit(1);

  if (!client) {
    return c.json({ error: "Client not found" }, 404);
  }

  let tenantSecret: string;
  try {
    tenantSecret = decryptSecret(
      client.dataPlaneJwtSecretEncrypted,
      env.encryptionKey
    );
  } catch {
    return c.json({ error: "Token exchange failed" }, 500);
  }

  const dpToken = await signDataPlaneToken(
    {
      sub: cpUser.sub,
      email: cpUser.email,
      clientId: client.slug,
      tier: cpUser.tier,
    },
    tenantSecret
  );

  await db.insert(usageLogs).values({
    clientId: cpUser.clientId,
    userId: cpUser.sub,
    eventType: "login",
    metadata: JSON.stringify({ action: "data_plane_token_issued" }),
  });

  return c.json({
    dataPlaneToken: dpToken,
    dataPlaneEndpoint: client.dataPlaneEndpoint,
    expiresIn: 900,
  });
});

authRoutes.get("/me", requireAuth, async (c) => {
  const cpUser = c.get("user");
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      tier: users.tier,
      staffBarcodeId: users.staffBarcodeId,
    })
    .from(users)
    .where(eq(users.id, cpUser.sub))
    .limit(1);

  return c.json({ user: user ?? null, session: cpUser });
});

export { encryptSecret, generateJwtSecret, hashPassword };
