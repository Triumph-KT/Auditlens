import { Hono } from "hono";
import { eq, and } from "drizzle-orm";
import { borrowers, borrowerRequests } from "@auditlens/data-db";
import {
  borrowerRequestSchema,
  reviewBorrowerRequestSchema,
} from "@auditlens/shared";
import { db } from "../db.js";
import {
  requireDpAuth,
  requireAdminAccess,
  requireHistoryAccess,
  type AppVariables,
} from "../middleware.js";
import { reportTransactionEvent } from "../services/transaction-reporter.js";
import { env } from "../env.js";

export const borrowerRequestRoutes = new Hono<{ Variables: AppVariables }>();

borrowerRequestRoutes.use("*", requireDpAuth);

/** Supervisor submits a patron registration request (does not create borrower). */
borrowerRequestRoutes.post("/", async (c) => {
  const user = c.get("user");
  if (user.tier === "assistant") {
    return c.json({ error: "Assistants cannot submit patron requests" }, 403);
  }

  const body = borrowerRequestSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [dup] = await db
    .select()
    .from(borrowers)
    .where(
      and(
        eq(borrowers.borrowerId, body.data.borrowerId),
        eq(borrowers.isActive, true)
      )
    )
    .limit(1);
  if (dup) {
    return c.json(
      { error: "Borrower already exists", borrowerId: body.data.borrowerId },
      409
    );
  }

  const [pending] = await db
    .select()
    .from(borrowerRequests)
    .where(
      and(
        eq(borrowerRequests.borrowerId, body.data.borrowerId),
        eq(borrowerRequests.status, "pending")
      )
    )
    .limit(1);
  if (pending) {
    return c.json({ error: "Request already pending for this ID" }, 409);
  }

  const [created] = await db
    .insert(borrowerRequests)
    .values({
      borrowerId: body.data.borrowerId,
      displayName: body.data.displayName,
      email: body.data.email,
      department: body.data.department,
      requestedBy: user.email,
      requestedByName: user.email,
      reviewNotes: body.data.notes,
    })
    .returning();

  await reportTransactionEvent({
    clientSlug: user.clientId,
    eventType: "borrower_request_submitted",
    staffUserId: user.sub,
    borrowerId: body.data.borrowerId,
    metadata: { requestId: created?.id },
  });

  return c.json(
    {
      request: created,
      message:
        "Patron request submitted to IT for review. The borrower will be notified after approval.",
    },
    201
  );
});

borrowerRequestRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const status = c.req.query("status") ?? "pending";
  const list = await db
    .select()
    .from(borrowerRequests)
    .where(eq(borrowerRequests.status, status as "pending" | "approved" | "rejected"));

  return c.json({ requests: list });
});

borrowerRequestRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!requireAdminAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const body = reviewBorrowerRequestSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const [req] = await db
    .select()
    .from(borrowerRequests)
    .where(eq(borrowerRequests.id, id))
    .limit(1);

  if (!req || req.status !== "pending") {
    return c.json({ error: "Request not found or already processed" }, 404);
  }

  if (body.data.action === "reject") {
    const [updated] = await db
      .update(borrowerRequests)
      .set({
        status: "rejected",
        reviewedBy: user.email,
        reviewedAt: new Date(),
        reviewNotes: body.data.reviewNotes,
      })
      .where(eq(borrowerRequests.id, id))
      .returning();
    return c.json({ request: updated });
  }

  const mergeId = body.data.mergeIntoBorrowerId;
  if (mergeId) {
    const [target] = await db
      .select()
      .from(borrowers)
      .where(eq(borrowers.borrowerId, mergeId))
      .limit(1);
    if (!target) {
      return c.json({ error: "Merge target borrower not found" }, 400);
    }
    const [updated] = await db
      .update(borrowerRequests)
      .set({
        status: "approved",
        reviewedBy: user.email,
        reviewedAt: new Date(),
        reviewNotes: body.data.reviewNotes ?? `Merged into ${mergeId}`,
        mergeIntoBorrowerId: mergeId,
        createdBorrowerId: mergeId,
        notifyEmailSentAt: new Date(),
      })
      .where(eq(borrowerRequests.id, id))
      .returning();

    console.log(
      `[AuditLens] Email to ${req.email}: Your patron account is linked to existing ID ${mergeId}.`
    );
    console.log(
      `[AuditLens] Notify supervisor ${req.requestedBy}: Request approved (merged).`
    );

    return c.json({ request: updated, borrower: target, merged: true });
  }

  const [borrower] = await db
    .insert(borrowers)
    .values({
      borrowerId: req.borrowerId,
      displayName: req.displayName,
      email: req.email,
      department: req.department,
      source: "manual",
      institutionalEmail: req.email,
    })
    .returning();

  const [updated] = await db
    .update(borrowerRequests)
    .set({
      status: "approved",
      reviewedBy: user.email,
      reviewedAt: new Date(),
      reviewNotes: body.data.reviewNotes,
      createdBorrowerId: req.borrowerId,
      notifyEmailSentAt: new Date(),
    })
    .where(eq(borrowerRequests.id, id))
    .returning();

  await reportTransactionEvent({
    clientSlug: user.clientId,
    eventType: "borrower_request_approved",
    staffUserId: user.sub,
    borrowerId: req.borrowerId,
  });

  console.log(
    `[AuditLens] Email to ${req.email}: Your media center borrowing account (${req.borrowerId}) has been approved.`
  );
  console.log(
    `[AuditLens] Notify supervisor ${req.requestedBy}: Patron ${req.displayName} approved.`
  );

  return c.json({ request: updated, borrower });
});
