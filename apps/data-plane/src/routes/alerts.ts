import { Hono } from "hono";
import { eq, desc, and } from "drizzle-orm";
import { supervisorAlerts } from "@auditlens/data-db";
import { db } from "../db.js";
import { requireDpAuth, requireHistoryAccess, type AppVariables } from "../middleware.js";

export const alertRoutes = new Hono<{ Variables: AppVariables }>();

alertRoutes.use("*", requireDpAuth);

alertRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (user.tier !== "supervisor" && user.tier !== "it_admin") {
    return c.json({ error: "Forbidden" }, 403);
  }

  const status = c.req.query("status") as
    | "open"
    | "acknowledged"
    | "resolved"
    | undefined;

  let query = db.select().from(supervisorAlerts).$dynamic();
  if (status) {
    query = query.where(eq(supervisorAlerts.status, status));
  }
  const alerts = await query
    .orderBy(desc(supervisorAlerts.createdAt))
    .limit(100);

  return c.json({ alerts });
});

alertRoutes.patch("/:id/acknowledge", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const [updated] = await db
    .update(supervisorAlerts)
    .set({
      status: "acknowledged",
      acknowledgedBy: user.email,
      acknowledgedAt: new Date(),
    })
    .where(eq(supervisorAlerts.id, id))
    .returning();

  if (!updated) return c.json({ error: "Not found" }, 404);
  return c.json({ alert: updated });
});

alertRoutes.patch("/:id/resolve", async (c) => {
  const user = c.get("user");
  if (user.tier !== "supervisor" && user.tier !== "it_admin") {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const [updated] = await db
    .update(supervisorAlerts)
    .set({
      status: "resolved",
      resolvedAt: new Date(),
    })
    .where(eq(supervisorAlerts.id, id))
    .returning();

  if (!updated) return c.json({ error: "Not found" }, 404);
  return c.json({ alert: updated });
});
