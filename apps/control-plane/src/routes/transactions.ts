import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { hashForStorage } from "@auditlens/auth";
import { clients, transactionEvents } from "@auditlens/control-db";
import { reportTransactionSchema } from "@auditlens/shared";
import { db } from "../db.js";
import { requireAuth, type AppVariables } from "../middleware.js";

export const transactionRoutes = new Hono<{ Variables: AppVariables }>();

/** Data plane reports anonymized transaction metadata (no borrower PII stored). */
transactionRoutes.post("/report", async (c) => {
  const internalKey = c.req.header("X-Internal-Key");
  const expected = process.env.DATA_PLANE_INTERNAL_KEY ?? "dev-data-plane-internal-key";
  if (internalKey !== expected) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = reportTransactionSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [client] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.slug, body.data.clientSlug))
    .limit(1);

  if (!client) return c.json({ error: "Client not found" }, 404);

  const borrowerIdHash = body.data.borrowerId
    ? hashForStorage(body.data.borrowerId)
    : null;

  await db.insert(transactionEvents).values({
    clientId: client.id,
    eventType: body.data.eventType,
    staffUserId: body.data.staffUserId ?? null,
    borrowerIdHash,
    assetTag: body.data.assetTag ?? null,
    auditType: body.data.auditType ?? null,
    metadata: body.data.metadata ? JSON.stringify(body.data.metadata) : null,
  });

  return c.json({ ok: true });
});

transactionRoutes.get("/", requireAuth, async (c) => {
  const cpUser = c.get("user");
  if (cpUser.tier !== "it_admin" && cpUser.tier !== "supervisor") {
    return c.json({ error: "Forbidden" }, 403);
  }

  const days = Number(c.req.query("days") ?? 30);
  const since = new Date(Date.now() - days * 86400000);

  const events = await db
    .select({
      id: transactionEvents.id,
      eventType: transactionEvents.eventType,
      borrowerIdHash: transactionEvents.borrowerIdHash,
      assetTag: transactionEvents.assetTag,
      auditType: transactionEvents.auditType,
      occurredAt: transactionEvents.occurredAt,
    })
    .from(transactionEvents)
    .where(eq(transactionEvents.clientId, cpUser.clientId));

  const filtered = events.filter((e) => e.occurredAt >= since);
  return c.json({
    events: filtered,
    note: "Borrower IDs are hashed — AuditLens does not store patron PII on the control plane.",
  });
});
