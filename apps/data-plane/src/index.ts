import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { auditRoutes } from "./routes/audits.js";
import { kitRoutes } from "./routes/kits.js";
import { borrowerRoutes } from "./routes/borrowers.js";
import { alertRoutes } from "./routes/alerts.js";
import { exportRoutes } from "./routes/export.js";
import { staffRoutes } from "./routes/staff.js";
import { assetRoutes } from "./routes/assets.js";
import { reservationRoutes } from "./routes/reservations.js";
import { loanRoutes } from "./routes/loans.js";
import { timelineRoutes } from "./routes/timeline.js";
import { integrationRoutes } from "./routes/integrations.js";
import { internalRoutes } from "./routes/internal.js";
import { borrowerRequestRoutes } from "./routes/borrower-requests.js";
import { registerTenant } from "./services/tenant-registry.js";
import { db } from "./db.js";
import { env } from "./env.js";

const app = new Hono();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: env.corsOrigin,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

app.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "data-plane",
    clientId: env.clientId,
    clientName: env.clientName,
    timestamp: new Date().toISOString(),
  })
);

app.route("/audits", auditRoutes);
app.route("/kits", kitRoutes);
app.route("/borrowers/requests", borrowerRequestRoutes);
app.route("/borrowers", borrowerRoutes);
app.route("/alerts", alertRoutes);
app.route("/export", exportRoutes);
app.route("/staff", staffRoutes);
app.route("/assets", assetRoutes);
app.route("/reservations", reservationRoutes);
app.route("/loans", loanRoutes);
app.route("/timeline", timelineRoutes);
app.route("/integrations", integrationRoutes);
app.route("/internal", internalRoutes);

registerTenant(db, {
  clientSlug: env.clientId,
  clientName: env.clientName,
  jwtSecret: env.jwtSecret,
}).catch(() => {});

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(
    `Data plane [${env.clientName}] listening on http://localhost:${info.port}`
  );
});

export default app;
