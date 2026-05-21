import { Hono } from "hono";
import { eq, and, gte, lte, desc } from "drizzle-orm";
import { reservations, assets } from "@auditlens/data-db";
import { createReservationSchema } from "@auditlens/shared";
import { syncReservations } from "../services/integration-service.js";
import { db } from "../db.js";
import { requireDpAuth, requireHistoryAccess, type AppVariables } from "../middleware.js";

export const reservationRoutes = new Hono<{ Variables: AppVariables }>();

reservationRoutes.use("*", requireDpAuth);

reservationRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const from = c.req.query("from");
  const to = c.req.query("to");
  const page = Number(c.req.query("page") ?? 1);
  const pageSize = Math.min(Number(c.req.query("pageSize") ?? 50), 200);
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (from) conditions.push(gte(reservations.startsAt, new Date(from)));
  if (to) conditions.push(lte(reservations.endsAt, new Date(to)));

  let query = db.select().from(reservations).$dynamic();
  if (conditions.length) query = query.where(and(...conditions));

  const list = await query
    .orderBy(desc(reservations.startsAt))
    .limit(pageSize)
    .offset(offset);

  return c.json({ reservations: list, page, pageSize });
});

reservationRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = createReservationSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [created] = await db
    .insert(reservations)
    .values({
      assetTag: body.data.assetTag,
      borrowerId: body.data.borrowerId,
      startsAt: new Date(body.data.startsAt),
      endsAt: new Date(body.data.endsAt),
      notes: body.data.notes,
      externalRef: body.data.externalRef,
      source: "manual",
      createdBy: user.email,
      status: "confirmed",
    })
    .returning();

  await db
    .update(assets)
    .set({ status: "reserved", updatedAt: new Date() })
    .where(eq(assets.assetTag, body.data.assetTag));

  return c.json({ reservation: created }, 201);
});

reservationRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = (await c.req.json()) as {
    status?: typeof reservations.$inferInsert.status;
    endsAt?: string;
    startsAt?: string;
  };

  const [updated] = await db
    .update(reservations)
    .set({
      ...(body.status && { status: body.status }),
      ...(body.endsAt && { endsAt: new Date(body.endsAt) }),
      ...(body.startsAt && { startsAt: new Date(body.startsAt) }),
      updatedAt: new Date(),
    })
    .where(eq(reservations.id, c.req.param("id")))
    .returning();

  if (!updated) return c.json({ error: "Not found" }, 404);
  return c.json({ reservation: updated });
});

reservationRoutes.post("/sync", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const result = await syncReservations(db, await c.req.json(), user.email);
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});
