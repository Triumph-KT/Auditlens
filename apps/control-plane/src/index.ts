import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { authRoutes } from "./routes/auth.js";
import { userRoutes } from "./routes/users.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { adminRoutes } from "./routes/admin.js";
import { institutionalAuthRoutes } from "./routes/institutional-auth.js";
import { publicRoutes } from "./routes/public.js";
import { transactionRoutes } from "./routes/transactions.js";
import { env } from "./env.js";
import { repairDemoClient } from "./repair-demo-client.js";

const app = new Hono();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: (origin) =>
      !origin ||
      origin === env.corsOrigin ||
      origin === "https://auditlens.siliktech.com" ||
      origin === "http://localhost:3020"
        ? origin ?? env.corsOrigin
        : env.corsOrigin,
    allowHeaders: ["Content-Type", "Authorization", "X-Platform-Admin-Key"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

app.get("/health", (c) =>
  c.json({ status: "ok", service: "control-plane", timestamp: new Date().toISOString() })
);

app.route("/public", publicRoutes);
app.route("/transactions", transactionRoutes);
app.route("/auth", authRoutes);
app.route("/users", userRoutes);
app.route("/analytics", analyticsRoutes);
app.route("/admin", adminRoutes);
app.route("/auth/institutional", institutionalAuthRoutes);

await repairDemoClient();

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`Control plane listening on http://localhost:${info.port}`);
});

export default app;
