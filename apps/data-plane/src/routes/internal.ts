import { Hono } from "hono";
import { registerTenantSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { registerTenant } from "../services/tenant-registry.js";
import { env } from "../env.js";

export const internalRoutes = new Hono();

internalRoutes.post("/register-tenant", async (c) => {
  const key = c.req.header("X-Internal-Key");
  const expected = process.env.DATA_PLANE_INTERNAL_KEY ?? "dev-data-plane-internal-key";
  if (key !== expected) return c.json({ error: "Unauthorized" }, 401);

  const body = registerTenantSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const tenant = await registerTenant(db, body.data);
  return c.json({ tenant: { clientSlug: tenant?.clientSlug, clientName: tenant?.clientName } }, 201);
});

internalRoutes.get("/health", (c) =>
  c.json({ service: "data-plane-internal", clientId: env.clientId })
);
