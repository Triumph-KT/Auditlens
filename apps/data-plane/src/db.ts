import { createDataDb, type DataDatabase } from "@auditlens/data-db";
import { env } from "./env.js";

export const db: DataDatabase = createDataDb(env.databaseUrl);
