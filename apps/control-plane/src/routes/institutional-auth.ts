import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import {
  signControlPlaneToken,
  signDataPlaneToken,
  decryptSecret,
} from "@auditlens/auth";
import { clients, users, clientAuthProviders } from "@auditlens/control-db";
import { db } from "../db.js";
import { env } from "../env.js";

export const institutionalAuthRoutes = new Hono();

/**
 * Institutional SSO callback (OIDC-shaped stub).
 * In production: exchange code with university IdP, map `sub` → user.
 */
institutionalAuthRoutes.post("/oidc/callback", async (c) => {
  const body = (await c.req.json()) as {
    email: string;
    subjectId: string;
    displayName: string;
    clientSlug?: string;
  };

  if (!body.email || !body.subjectId) {
    return c.json({ error: "Invalid OIDC payload" }, 400);
  }

  const slug = body.clientSlug ?? "demo-university";
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.slug, slug), eq(clients.isActive, true)))
    .limit(1);

  if (!client) return c.json({ error: "Client not found" }, 404);

  let [user] = await db
    .select()
    .from(users)
    .where(
      and(eq(users.clientId, client.id), eq(users.email, body.email.toLowerCase()))
    )
    .limit(1);

  if (!user) {
    return c.json(
      {
        error: "No AuditLens account linked to this institutional identity",
        code: "USER_NOT_PROVISIONED",
      },
      403
    );
  }

  await db
    .update(users)
    .set({
      externalSubjectId: body.subjectId,
      authProvider: "oidc",
      lastLoginAt: new Date(),
    })
    .where(eq(users.id, user.id));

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
      sub: user.id,
      email: user.email,
      clientId: client.slug,
      tier: user.tier,
    },
    tenantSecret
  );

  return c.json({
    token,
    dataPlaneToken: dpToken,
    dataPlaneEndpoint: client.dataPlaneEndpoint,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      tier: user.tier,
      authProvider: "oidc",
    },
  });
});

institutionalAuthRoutes.get("/providers", async (c) => {
  const clientSlug = c.req.query("client") ?? "demo-university";
  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.slug, clientSlug))
    .limit(1);

  if (!client) return c.json({ providers: [] });

  const providers = await db
    .select({
      id: clientAuthProviders.id,
      name: clientAuthProviders.name,
      providerType: clientAuthProviders.providerType,
      isEnabled: clientAuthProviders.isEnabled,
    })
    .from(clientAuthProviders)
    .where(
      and(
        eq(clientAuthProviders.clientId, client.id),
        eq(clientAuthProviders.isEnabled, true)
      )
    );

  return c.json({
    clientSlug,
    providers,
    architecture: {
      controlPlane: "Staff login, tiers, subscription — no borrower PII",
      dataPlane:
        "Borrower/asset/audit data stays on client infrastructure; patron lookup via client IT APIs",
    },
  });
});
