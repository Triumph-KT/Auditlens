import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.CONTROL_DATABASE_URL ??
      "postgresql://auditlens:auditlens@localhost:54320/auditlens_control",
  },
});
