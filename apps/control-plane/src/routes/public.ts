import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { registerInstitutionSchema } from "@auditlens/shared";
import { clients } from "@auditlens/control-db";
import { db } from "../db.js";
import { registerInstitution } from "../services/tenant-provision.js";

export const publicRoutes = new Hono();

publicRoutes.get("/institutions/:slug", async (c) => {
  const slug = c.req.param("slug");
  const [client] = await db
    .select({
      slug: clients.slug,
      clientName: clients.clientName,
      subscriptionStatus: clients.subscriptionStatus,
      isActive: clients.isActive,
    })
    .from(clients)
    .where(eq(clients.slug, slug))
    .limit(1);

  if (!client || !client.isActive) {
    return c.json({ error: "Institution not found" }, 404);
  }
  return c.json({ institution: client });
});

publicRoutes.get("/institutions", async (c) => {
  const list = await db
    .select({
      slug: clients.slug,
      clientName: clients.clientName,
      subscriptionStatus: clients.subscriptionStatus,
    })
    .from(clients)
    .where(eq(clients.isActive, true));
  return c.json({ institutions: list });
});

publicRoutes.post("/register-institution", async (c) => {
  const body = registerInstitutionSchema.safeParse(await c.req.json());
  if (!body.success) {
    return c.json({ error: body.error.flatten() }, 400);
  }

  const result = await registerInstitution(db, {
    institutionName: body.data.institutionName,
    slug: body.data.slug,
    contactEmail: body.data.contactEmail,
    staff: body.data.staff,
  });

  if ("error" in result) {
    return c.json(
      { error: typeof result.error === "string" ? result.error : "Registration failed" },
      result.status
    );
  }

  return c.json(result, 201);
});
