import { createDataDb } from "@auditlens/data-db";
import { seedEnterprise } from "./seed-enterprise-lib.js";
import { env } from "./env.js";

const url =
  process.env.DATA_DATABASE_URL ?? env.databaseUrl;

const db = createDataDb(url);
seedEnterprise(db)
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
