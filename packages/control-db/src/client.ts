import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";
import * as authSchema from "./schema-auth.js";

const fullSchema = { ...schema, ...authSchema };

export function createControlDb(connectionString: string) {
  const client = postgres(connectionString, { max: 10 });
  return drizzle(client, { schema: fullSchema });
}

export type ControlDatabase = ReturnType<typeof createControlDb>;
