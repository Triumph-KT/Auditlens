import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url =
  process.env.CONTROL_DATABASE_URL ??
  "postgresql://auditlens:auditlens@localhost:54320/auditlens_control";

async function main() {
  const client = postgres(url, { max: 1 });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Control plane migrations complete");
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
