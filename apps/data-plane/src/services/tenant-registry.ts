import { eq } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import { tenantRegistry } from "@auditlens/data-db";
import { env } from "../env.js";

export async function resolveTenantSecret(
  db: DataDatabase,
  clientSlug: string
): Promise<string | null> {
  const [row] = await db
    .select({ jwtSecret: tenantRegistry.jwtSecret })
    .from(tenantRegistry)
    .where(eq(tenantRegistry.clientSlug, clientSlug))
    .limit(1);

  if (row) return row.jwtSecret;

  if (clientSlug === env.clientId) return env.jwtSecret;
  return null;
}

export async function registerTenant(
  db: DataDatabase,
  input: { clientSlug: string; clientName: string; jwtSecret: string }
) {
  const [existing] = await db
    .select()
    .from(tenantRegistry)
    .where(eq(tenantRegistry.clientSlug, input.clientSlug))
    .limit(1);

  if (existing) {
    await db
      .update(tenantRegistry)
      .set({
        clientName: input.clientName,
        jwtSecret: input.jwtSecret,
        isActive: true,
      })
      .where(eq(tenantRegistry.id, existing.id));
    return existing;
  }

  const [created] = await db
    .insert(tenantRegistry)
    .values({
      clientSlug: input.clientSlug,
      clientName: input.clientName,
      jwtSecret: input.jwtSecret,
    })
    .returning();

  return created;
}
