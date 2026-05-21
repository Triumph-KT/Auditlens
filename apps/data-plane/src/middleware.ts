import type { Context, Next } from "hono";
import {
  verifyDataPlaneToken,
  tierCanAccessDataPlaneHistory,
  tierCanManageDataPlane,
} from "@auditlens/auth";
import type { DataPlaneTokenPayload, UserTier } from "@auditlens/shared";
import { env } from "./env.js";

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
    const user = await verifyDataPlaneToken(token, env.jwtSecret);
    if (user.clientId !== env.clientId) {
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
