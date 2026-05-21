import { Hono } from "hono";
import { eq, desc, gte, sql, and } from "drizzle-orm";
import { usageLogs, clients } from "@auditlens/control-db";
import { db } from "../db.js";
import { requireAuth, type AppVariables } from "../middleware.js";

export const analyticsRoutes = new Hono<{ Variables: AppVariables }>();

analyticsRoutes.use("*", requireAuth);

analyticsRoutes.get("/usage", async (c) => {
  const cpUser = c.get("user");
  if (cpUser.tier !== "supervisor" && cpUser.tier !== "it_admin") {
    return c.json({ error: "Forbidden" }, 403);
  }

  const days = Number(c.req.query("days") ?? 30);
  const since = new Date();
  since.setDate(since.getDate() - days);

  const events = await db
    .select({
      eventType: usageLogs.eventType,
      count: sql<number>`count(*)::int`,
    })
    .from(usageLogs)
    .where(
      and(
        eq(usageLogs.clientId, cpUser.clientId),
        gte(usageLogs.createdAt, since)
      )
    )
    .groupBy(usageLogs.eventType);

  const recent = await db
    .select({
      id: usageLogs.id,
      eventType: usageLogs.eventType,
      metadata: usageLogs.metadata,
      createdAt: usageLogs.createdAt,
    })
    .from(usageLogs)
    .where(eq(usageLogs.clientId, cpUser.clientId))
    .orderBy(desc(usageLogs.createdAt))
    .limit(50);

  const [client] = await db
    .select({
      subscriptionStatus: clients.subscriptionStatus,
      clientName: clients.clientName,
    })
    .from(clients)
    .where(eq(clients.id, cpUser.clientId))
    .limit(1);

  return c.json({
    client,
    periodDays: days,
    eventCounts: events,
    recentActivity: recent,
  });
});

analyticsRoutes.post("/events", async (c) => {
  const cpUser = c.get("user");
  const body = (await c.req.json()) as {
    eventType: typeof usageLogs.$inferInsert.eventType;
    metadata?: Record<string, unknown>;
  };

  await db.insert(usageLogs).values({
    clientId: cpUser.clientId,
    userId: cpUser.sub,
    eventType: body.eventType,
    metadata: body.metadata ? JSON.stringify(body.metadata) : null,
  });

  return c.json({ ok: true });
});
