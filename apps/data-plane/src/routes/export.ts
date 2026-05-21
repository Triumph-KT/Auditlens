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
