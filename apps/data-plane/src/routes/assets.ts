import { Hono } from "hono";
import {
  resolveAssetByTag,
  registerAsset,
  createFamilyWithComponents,
  listAssets,
  requestPendingRegistration,
  approveRegistration,
} from "../services/asset-service.js";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireAdminAccess,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";
import { eq, desc } from "drizzle-orm";
import { pendingRegistrations } from "@auditlens/data-db";

export const assetRoutes = new Hono<{ Variables: AppVariables }>();

assetRoutes.use("*", requireDpAuth);

assetRoutes.get("/lookup/:tag", async (c) => {
  const tag = c.req.param("tag");
  const resolved = await resolveAssetByTag(db, tag);
  if (!resolved) {
    return c.json(
      {
        found: false,
        code: "ASSET_NOT_FOUND",
        message: "Asset not registered. Supervisor can register this tag.",
      },
      404
    );
  }
  return c.json({ found: true, ...resolved });
});

assetRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const page = Number(c.req.query("page") ?? 1);
  const pageSize = Math.min(Number(c.req.query("pageSize") ?? 50), 200);
  const status = c.req.query("status");
  const result = await listAssets(db, { page, pageSize, status });
  return c.json(result);
});

assetRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier) && user.tier !== "supervisor") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await registerAsset(db, await c.req.json(), user.email);
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result, result.status);
});

assetRoutes.post("/families", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier) && user.tier !== "supervisor") {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await createFamilyWithComponents(db, await c.req.json());
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result, result.status);
});

assetRoutes.post("/register-request", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json()) as {
    scannedTag: string;
    familyCode?: string;
    name?: string;
    serial?: string;
  };
  const result = await requestPendingRegistration(
    db,
    body.scannedTag,
    user.email,
    body
  );
  return c.json(result, result.status);
});

assetRoutes.get("/registrations/pending", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const list = await db
    .select()
    .from(pendingRegistrations)
    .where(eq(pendingRegistrations.status, "pending"))
    .orderBy(desc(pendingRegistrations.createdAt));
  return c.json({ registrations: list });
});

assetRoutes.post("/registrations/:id/approve", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await approveRegistration(
    db,
    c.req.param("id"),
    await c.req.json(),
    user.email
  );
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});
