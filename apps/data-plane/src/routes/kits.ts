import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { kits, kitComponents } from "@auditlens/data-db";
import { createKitSchema } from "@auditlens/shared";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireAdminAccess,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";

export const kitRoutes = new Hono<{ Variables: AppVariables }>();

kitRoutes.use("*", requireDpAuth);

kitRoutes.get("/", async (c) => {
  const user = c.get("user");
  const barcode = c.req.query("barcode");

  if (barcode) {
    const { resolveAssetByTag } = await import("../services/asset-service.js");
    const assetResolved = await resolveAssetByTag(db, barcode);
    if (assetResolved) {
      return c.json({
        kit: {
          kitId: assetResolved.kitId,
          kitName: assetResolved.kitName,
          assetTag: assetResolved.asset.assetTag,
          components: assetResolved.components,
        },
      });
    }

    const [kit] = await db
      .select()
      .from(kits)
      .where(and(eq(kits.kitId, barcode), eq(kits.isActive, true)))
      .limit(1);

    if (!kit) return c.json({ error: "Kit or asset not found" }, 404);

    const components = await db
      .select()
      .from(kitComponents)
      .where(eq(kitComponents.kitId, kit.id))
      .orderBy(kitComponents.sortOrder);

    return c.json({
      kit: {
        ...kit,
        assetTag: kit.kitId,
        components: components.map((comp) => ({
          id: comp.id,
          name: comp.name,
          required: comp.required,
        })),
      },
    });
  }

  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const allKits = await db.select().from(kits).where(eq(kits.isActive, true));
  return c.json({ kits: allKits });
});

kitRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = createKitSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [kit] = await db
    .insert(kits)
    .values({
      kitId: body.data.kitId,
      kitName: body.data.kitName,
      description: body.data.description,
    })
    .returning();

  if (!kit) return c.json({ error: "Failed" }, 500);

  await db.insert(kitComponents).values(
    body.data.components.map((comp, i) => ({
      kitId: kit.id,
      name: comp.name,
      required: comp.required,
      sortOrder: String(i),
    }))
  );

  return c.json({ kit }, 201);
});

kitRoutes.patch("/:kitId", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const kitId = c.req.param("kitId");
  const body = (await c.req.json()) as { isActive?: boolean; kitName?: string };

  const [updated] = await db
    .update(kits)
    .set({
      ...(body.isActive !== undefined && { isActive: body.isActive }),
      ...(body.kitName && { kitName: body.kitName }),
      updatedAt: new Date(),
    })
    .where(eq(kits.kitId, kitId))
    .returning();

  if (!updated) return c.json({ error: "Not found" }, 404);
  return c.json({ kit: updated });
});
