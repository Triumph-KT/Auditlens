import { Hono } from "hono";
import { eq, and, ilike, or } from "drizzle-orm";
import { borrowers } from "@auditlens/data-db";
import {
  createBorrowerSchema,
  updateBorrowerSchema,
  borrowerCsvImportSchema,
} from "@auditlens/shared";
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
        hint: "Try institutional sync or ask IT to register this patron",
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

  const q = c.req.query("q")?.trim();
  let list = await db.select().from(borrowers);

  if (q) {
    const pattern = `%${q}%`;
    list = await db
      .select()
      .from(borrowers)
      .where(
        or(
          ilike(borrowers.borrowerId, pattern),
          ilike(borrowers.displayName, pattern),
          ilike(borrowers.email, pattern)
        )
      );
  }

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
    .values({ ...body.data, source: "manual" })
    .returning();

  return c.json({ borrower: created }, 201);
});

borrowerRoutes.post("/import", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = borrowerCsvImportSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  let created = 0;
  let skipped = 0;
  for (const row of body.data.rows) {
    const [ex] = await db
      .select()
      .from(borrowers)
      .where(eq(borrowers.borrowerId, row.borrowerId))
      .limit(1);
    if (ex) {
      skipped++;
      continue;
    }
    await db.insert(borrowers).values({
      borrowerId: row.borrowerId,
      displayName: row.displayName,
      email: row.email,
      department: row.department,
      source: "csv_import",
    });
    created++;
  }

  return c.json({ created, skipped });
});

borrowerRoutes.patch("/:borrowerId", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const borrowerId = c.req.param("borrowerId");
  const body = updateBorrowerSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [updated] = await db
    .update(borrowers)
    .set({
      ...(body.data.displayName && { displayName: body.data.displayName }),
      ...(body.data.email !== undefined && { email: body.data.email }),
      ...(body.data.department !== undefined && {
        department: body.data.department,
      }),
      ...(body.data.isActive !== undefined && { isActive: body.data.isActive }),
      updatedAt: new Date(),
    })
    .where(eq(borrowers.borrowerId, borrowerId))
    .returning();

  if (!updated) return c.json({ error: "Borrower not found" }, 404);
  return c.json({ borrower: updated });
});
