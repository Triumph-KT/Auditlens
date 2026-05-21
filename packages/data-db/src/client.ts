import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";
import * as enterprise from "./schema-enterprise.js";

const fullSchema = { ...schema, ...enterprise };

export function createDataDb(connectionString: string) {
  const client = postgres(connectionString, { max: 10 });
  return drizzle(client, { schema: fullSchema });
}

export type DataDatabase = ReturnType<typeof createDataDb>;
