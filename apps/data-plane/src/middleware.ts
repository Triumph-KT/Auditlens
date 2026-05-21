import type { Context, Next } from "hono";
import {
  verifyDataPlaneToken,
  tierCanAccessDataPlaneHistory,
  tierCanManageDataPlane,
} from "@auditlens/auth";
import type { DataPlaneTokenPayload, UserTier } from "@auditlens/shared";
import { env } from "./env.js";
import { db } from "./db.js";
import { resolveTenantSecret } from "./services/tenant-registry.js";

export type AppVariables = {
  user: DataPlaneTokenPayload;
};

export async function requireDpAuth(c: Context, next: Next) {
  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  try {
    const token = header.slice(7);
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("Invalid token");
    const payload = JSON.parse(
      Buffer.from(parts[1]!, "base64url").toString("utf8")
    ) as { clientId?: string };
    const clientSlug = payload.clientId;
    if (!clientSlug) throw new Error("Missing clientId");

    const secret = await resolveTenantSecret(db, clientSlug);
    if (!secret) {
      return c.json({ error: "Unknown tenant" }, 403);
    }

    const user = await verifyDataPlaneToken(token, secret);
    if (user.clientId !== clientSlug) {
      return c.json({ error: "Client mismatch" }, 403);
    }
    c.set("user", user);
    await next();
  } catch {
    return c.json({ error: "Invalid or expired data plane token" }, 401);
  }
}

export function requireHistoryAccess(tier: UserTier): boolean {
  return tierCanAccessDataPlaneHistory(tier);
}

export function requireAdminAccess(tier: UserTier): boolean {
  return tierCanManageDataPlane(tier);
}
