import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { hashPassword, tierCanCreateStaffTier, tierCanManageStaff } from "@auditlens/auth";
import { users } from "@auditlens/control-db";
import { createUserSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { requireAuth, type AppVariables } from "../middleware.js";

export const userRoutes = new Hono<{ Variables: AppVariables }>();

userRoutes.use("*", requireAuth);

userRoutes.get("/", async (c) => {
  const cpUser = c.get("user");
  if (!tierCanManageStaff(cpUser.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const list = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      tier: users.tier,
      staffBarcodeId: users.staffBarcodeId,
      isActive: users.isActive,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.clientId, cpUser.clientId));

  return c.json({ users: list });
});

userRoutes.post("/", async (c) => {
  const cpUser = c.get("user");
  if (!tierCanManageStaff(cpUser.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = createUserSchema.safeParse(await c.req.json());
  if (!body.success) {
    return c.json({ error: body.error.flatten() }, 400);
  }

  if (!tierCanCreateStaffTier(cpUser.tier, body.data.tier)) {
    return c.json(
      {
        error:
          cpUser.tier === "supervisor"
            ? "Supervisors may only create supervisor and assistant accounts"
            : "Forbidden tier",
      },
      403
    );
  }

  const passwordHash = await hashPassword(body.data.password);

  const [created] = await db
    .insert(users)
    .values({
      clientId: cpUser.clientId,
      email: body.data.email.toLowerCase(),
      passwordHash,
      displayName: body.data.displayName,
      tier: body.data.tier,
      staffBarcodeId:
        body.data.staffBarcodeId ??
        (body.data.tier === "assistant"
          ? `STAFF-${body.data.email.split("@")[0]?.toUpperCase().slice(0, 8) ?? "NEW"}`
          : null),
    })
    .returning({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      tier: users.tier,
      staffBarcodeId: users.staffBarcodeId,
    });

  return c.json({ user: created }, 201);
});

userRoutes.patch("/:id", async (c) => {
  const cpUser = c.get("user");
  if (!tierCanManageStaff(cpUser.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const body = (await c.req.json()) as {
    isActive?: boolean;
    tier?: "supervisor" | "it_admin" | "assistant";
    displayName?: string;
    staffBarcodeId?: string;
  };

  if (body.tier && !tierCanCreateStaffTier(cpUser.tier, body.tier)) {
    return c.json({ error: "Cannot assign this tier" }, 403);
  }

  const [updated] = await db
    .update(users)
    .set({
      ...(body.isActive !== undefined && { isActive: body.isActive }),
      ...(body.tier && { tier: body.tier }),
      ...(body.displayName && { displayName: body.displayName }),
      ...(body.staffBarcodeId !== undefined && {
        staffBarcodeId: body.staffBarcodeId,
      }),
      updatedAt: new Date(),
    })
    .where(and(eq(users.id, id), eq(users.clientId, cpUser.clientId)))
    .returning();

  if (!updated) return c.json({ error: "User not found" }, 404);
  return c.json({ user: updated });
});
