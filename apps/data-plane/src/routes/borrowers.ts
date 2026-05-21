import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { borrowers } from "@auditlens/data-db";
import { createBorrowerSchema } from "@auditlens/shared";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireAdminAccess,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";

export const borrowerRoutes = new Hono<{ Variables: AppVariables }>();

borrowerRoutes.use("*", requireDpAuth);

borrowerRoutes.get("/lookup/:borrowerId", async (c) => {
  const borrowerId = c.req.param("borrowerId");
  const sync = c.req.query("sync") !== "false";
  const { lookupBorrower } = await import("../services/patron-service.js");
  const result = await lookupBorrower(db, borrowerId, {
    syncFromInstitution: sync,
  });

  if (!result) {
    return c.json(
      {
        error: "Borrower not found",
        code: "BORROWER_NOT_FOUND",
        hint: "Try institutional sync or register via IT",
      },
      404
    );
  }
  return c.json({ borrower: result.borrower, source: result.source });
});

borrowerRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const list = await db
    .select()
    .from(borrowers)
    .where(eq(borrowers.isActive, true));
  return c.json({ borrowers: list });
});

borrowerRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = createBorrowerSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [created] = await db
    .insert(borrowers)
    .values(body.data)
    .returning();

  return c.json({ borrower: created }, 201);
});
