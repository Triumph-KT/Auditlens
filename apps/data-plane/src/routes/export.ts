import { Hono } from "hono";
import { desc } from "drizzle-orm";
import {
  auditRecords,
  borrowers,
  checkedComponents,
  kits,
  kitComponents,
  supervisorAlerts,
} from "@auditlens/data-db";
import { exportOptionsSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { requireDpAuth, requireAdminAccess, type AppVariables } from "../middleware.js";

export const exportRoutes = new Hono<{ Variables: AppVariables }>();

exportRoutes.use("*", requireDpAuth);

exportRoutes.get("/full", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "IT Admin export only" }, 403);
  }

  const [allBorrowers, allKits, allAudits, allAlerts] = await Promise.all([
    db.select().from(borrowers),
    db.select().from(kits),
    db.select().from(auditRecords).orderBy(desc(auditRecords.createdAt)).limit(10000),
    db.select().from(supervisorAlerts).orderBy(desc(supervisorAlerts.createdAt)),
  ]);

  const allComponents = await db.select().from(checkedComponents);
  const allKitComponents = await db.select().from(kitComponents);

  const exportedAt = new Date().toISOString();

  return c.json({
    exportedAt,
    exportedBy: user.email,
    data: {
      borrowers: allBorrowers,
      kits: allKits,
      kitComponents: allKitComponents,
      auditRecords: allAudits,
      checkedComponents: allComponents,
      alerts: allAlerts,
    },
  });
});

exportRoutes.post("/custom", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "IT Admin export only" }, 403);
  }

  const body = exportOptionsSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const opts = body.data;
  const data: Record<string, unknown> = {};

  if (opts.includeBorrowers) {
    const rows = await db.select().from(borrowers);
    data.borrowers = opts.anonymizeBorrowerNames
      ? rows.map((b) => ({
          ...b,
          displayName: "[redacted]",
          email: null,
          institutionalEmail: null,
        }))
      : rows;
  }
  if (opts.includeAudits) {
    data.auditRecords = await db
      .select()
      .from(auditRecords)
      .orderBy(desc(auditRecords.createdAt))
      .limit(10000);
  }
  if (opts.includeAssets) {
    data.kits = await db.select().from(kits);
  }

  return c.json({
    exportedAt: new Date().toISOString(),
    exportedBy: user.email,
    options: opts,
    data,
  });
});
