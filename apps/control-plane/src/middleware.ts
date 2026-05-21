import type { Context, Next } from "hono";
import { verifyControlPlaneToken } from "@auditlens/auth";
import type { ControlPlaneTokenPayload } from "@auditlens/shared";
import { env } from "./env.js";

export type AppVariables = {
  user: ControlPlaneTokenPayload;
};

export async function requireAuth(
  c: Context<{ Variables: AppVariables }>,
  next: Next
) {
  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer ")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  try {
    const token = header.slice(7);
    const user = await verifyControlPlaneToken(token, env.jwtSecret);
    c.set("user", user);
    await next();
  } catch {
    return c.json({ error: "Invalid or expired token" }, 401);
  }
}
