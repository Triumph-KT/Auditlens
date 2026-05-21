import { Hono } from "hono";
import { eq, desc, and, gte, lte } from "drizzle-orm";
import { auditRecords, checkedComponents } from "@auditlens/data-db";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";
import { createAudit, getCustodyHistory } from "../services/audit-service.js";
import { reportTransactionEvent } from "../services/transaction-reporter.js";

export const auditRoutes = new Hono<{ Variables: AppVariables }>();

auditRoutes.use("*", requireDpAuth);

auditRoutes.post("/", async (c) => {
  const user = c.get("user");
  const body = await c.req.json();
  const result = await createAudit(db, body, {
    userId: user.sub,
    email: user.email,
    tier: user.tier,
  });

  if ("blocked" in result && result.blocked) {
    await reportTransactionEvent({
      clientSlug: user.clientId,
      eventType: "audit_blocked",
      staffUserId: user.sub,
      borrowerId: body.borrowerId,
      assetTag: body.assetTag,
      auditType: body.auditType,
    });
    return c.json(
      {
        blocked: true,
        reason: result.reason,
        hasIssues: result.hasIssues,
      },
      422
    );
  }

  if ("error" in result) {
    return c.json({ error: result.error }, result.status);
  }

  await reportTransactionEvent({
    clientSlug: user.clientId,
    eventType:
      body.auditType === "checkout" ? "audit_checkout" : "audit_checkin",
    staffUserId: user.sub,
    borrowerId: body.borrowerId,
    assetTag: body.assetTag,
    auditType: body.auditType,
  });

  return c.json({ record: result.record }, result.status);
});

auditRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Assistants cannot view audit history" }, 403);
  }

  const kitId = c.req.query("kitId");
  const borrowerId = c.req.query("borrowerId");
  const auditType = c.req.query("auditType") as "checkout" | "checkin" | undefined;
  const from = c.req.query("from");
  const to = c.req.query("to");
  const limit = Math.min(Number(c.req.query("limit") ?? 50), 200);

  const conditions = [];
  if (kitId) conditions.push(eq(auditRecords.kitId, kitId));
  if (borrowerId) conditions.push(eq(auditRecords.borrowerId, borrowerId));
  if (auditType) conditions.push(eq(auditRecords.auditType, auditType));
  if (from) conditions.push(gte(auditRecords.createdAt, new Date(from)));
  if (to) conditions.push(lte(auditRecords.createdAt, new Date(to)));

  let query = db.select().from(auditRecords).$dynamic();
  if (conditions.length) {
    query = query.where(and(...conditions));
  }
  const records = await query
    .orderBy(desc(auditRecords.createdAt))
    .limit(limit);

  return c.json({ records });
});

auditRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const [record] = await db
    .select()
    .from(auditRecords)
    .where(eq(auditRecords.id, id))
    .limit(1);

  if (!record) return c.json({ error: "Not found" }, 404);

  const components = await db
    .select()
    .from(checkedComponents)
    .where(eq(checkedComponents.recordId, id));

  return c.json({ record, components });
});

auditRoutes.get("/custody/:kitId", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const kitId = c.req.param("kitId");
  const history = await getCustodyHistory(db, kitId);
  return c.json(history);
});
