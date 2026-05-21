import { Hono } from "hono";
import { eq, and, desc } from "drizzle-orm";
import { activeLoans } from "@auditlens/data-db";
import { extendLoan } from "../services/loan-service.js";
import { db } from "../db.js";
import { requireDpAuth, requireHistoryAccess, type AppVariables } from "../middleware.js";

export const loanRoutes = new Hono<{ Variables: AppVariables }>();

loanRoutes.use("*", requireDpAuth);

loanRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const activeOnly = c.req.query("active") !== "false";
  let loanQuery = db.select().from(activeLoans).$dynamic();
  if (activeOnly) {
    loanQuery = loanQuery.where(eq(activeLoans.isActive, true));
  }
  const loans = await loanQuery.orderBy(desc(activeLoans.dueAt));

  return c.json({ loans });
});

loanRoutes.get("/overdue", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const now = new Date();
  const loans = await db
    .select()
    .from(activeLoans)
    .where(
      and(eq(activeLoans.isActive, true))
    )
    .orderBy(desc(activeLoans.dueAt));

  const overdue = loans.filter((l) => l.dueAt < now);
  return c.json({ overdue, count: overdue.length });
});

loanRoutes.post("/:assetTag/extend", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const result = await extendLoan(
    db,
    c.req.param("assetTag"),
    await c.req.json(),
    user.email
  );
  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});
