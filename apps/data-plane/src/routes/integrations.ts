import { Hono } from "hono";
import { eq, desc } from "drizzle-orm";
import { integrationConfigs, syncRuns } from "@auditlens/data-db";
import {
  runAlmaAssetSync,
  importCsvAssets,
  upsertPatronIntegration,
  testPatronConnection,
} from "../services/integration-service.js";
import { patronIntegrationSchema } from "@auditlens/shared";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireAdminAccess,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";
export const integrationRoutes = new Hono<{ Variables: AppVariables }>();

integrationRoutes.use("*", requireDpAuth);

integrationRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const configs = await db.select().from(integrationConfigs);
  return c.json({ integrations: configs });
});

integrationRoutes.get("/sync-history", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const runs = await db
    .select()
    .from(syncRuns)
    .orderBy(desc(syncRuns.startedAt))
    .limit(20);
  return c.json({ runs });
});

integrationRoutes.post("/alma/sync", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier) && user.tier !== "supervisor") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await runAlmaAssetSync(db);
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});

integrationRoutes.put("/patron", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const body = patronIntegrationSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);
  const config = await upsertPatronIntegration(db, body.data);
  return c.json({ integration: config });
});

integrationRoutes.post("/patron/test", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await testPatronConnection(db);
  return c.json(result);
});

integrationRoutes.post("/csv/import", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier) && user.tier !== "supervisor") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await importCsvAssets(db, await c.req.json());
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});
