import { Hono } from "hono";
import {
  getTimelineByAsset,
  getTimelineByUser,
  getFleetOverview,
  getActivityHeatmap,
  getHourlyActivity,
} from "../services/loan-service.js";
import { db } from "../db.js";
import { requireDpAuth, requireHistoryAccess, type AppVariables } from "../middleware.js";

export const timelineRoutes = new Hono<{ Variables: AppVariables }>();

timelineRoutes.use("*", requireDpAuth);

function parseRange(c: { req: { query: (k: string) => string | undefined } }) {
  const days = Number(c.req.query("days") ?? 30);
  const to = c.req.query("to") ? new Date(c.req.query("to")!) : new Date();
  const from = c.req.query("from")
    ? new Date(c.req.query("from")!)
    : new Date(to.getTime() - days * 86400000);
  return { from, to };
}

timelineRoutes.get("/fleet", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const page = Number(c.req.query("page") ?? 1);
  const pageSize = Math.min(Number(c.req.query("pageSize") ?? 50), 200);
  const result = await getFleetOverview(db, page, pageSize);
  return c.json(result);
});

timelineRoutes.get("/asset/:tag", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const { from, to } = parseRange(c);
  const result = await getTimelineByAsset(db, c.req.param("tag"), from, to);
  return c.json(result);
});

timelineRoutes.get("/user/:borrowerId", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const { from, to } = parseRange(c);
  const page = Number(c.req.query("page") ?? 1);
  const pageSize = Math.min(Number(c.req.query("pageSize") ?? 50), 200);
  const result = await getTimelineByUser(
    db,
    c.req.param("borrowerId"),
    from,
    to,
    page,
    pageSize
  );
  return c.json(result);
});

timelineRoutes.get("/analytics/heatmap", async (c) => {
  const user = c.get("user");
  if (!requireHistoryAccess(user.tier)) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const { from, to } = parseRange(c);
  const [heatmap, hourly] = await Promise.all([
    getActivityHeatmap(db, from, to),
    getHourlyActivity(db, from, to),
  ]);
  return c.json({ heatmap, hourly });
});
