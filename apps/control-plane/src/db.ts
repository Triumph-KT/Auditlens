import { createControlDb, type ControlDatabase } from "@auditlens/control-db";
import { env } from "./env.js";

export const db: ControlDatabase = createControlDb(env.databaseUrl);
