import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { authRoutes } from "./routes/auth.js";
import { userRoutes } from "./routes/users.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { adminRoutes } from "./routes/admin.js";
import { institutionalAuthRoutes } from "./routes/institutional-auth.js";
import { env } from "./env.js";

const app = new Hono();

app.use("*", logger());
app.use(
  "*",
  cors({
    origin: env.corsOrigin,
    allowHeaders: ["Content-Type", "Authorization", "X-Platform-Admin-Key"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);

app.get("/health", (c) =>
  c.json({ status: "ok", service: "control-plane", timestamp: new Date().toISOString() })
);

app.route("/auth", authRoutes);
app.route("/users", userRoutes);
app.route("/analytics", analyticsRoutes);
app.route("/admin", adminRoutes);
app.route("/auth/institutional", institutionalAuthRoutes);

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`Control plane listening on http://localhost:${info.port}`);
});

export default app;
