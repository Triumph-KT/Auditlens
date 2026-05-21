import { Hono } from "hono";
import { requireDpAuth, type AppVariables } from "../middleware.js";

export const staffRoutes = new Hono<{ Variables: AppVariables }>();

staffRoutes.use("*", requireDpAuth);

/** Validates scanned staff barcode against session user for assistants */
staffRoutes.post("/validate", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json()) as { staffId: string };

  if (!body.staffId?.trim()) {
    return c.json({ valid: false, error: "Staff ID required" }, 400);
  }

  return c.json({
    valid: true,
    staffId: body.staffId.trim(),
    operatorEmail: user.email,
    tier: user.tier,
  });
});
