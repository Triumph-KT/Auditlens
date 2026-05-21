import { eq, and } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import { borrowers, integrationConfigs } from "@auditlens/data-db";

/** Mock institutional directory — replace with Alma/LDAP REST in production */
const INSTITUTIONAL_DIRECTORY: Record<
  string,
  { displayName: string; email: string; department: string }
> = {
  U99999999: {
    displayName: "Jordan Newstudent",
    email: "jordan.newstudent@demo.edu",
    department: "Film",
  },
  U55555555: {
    displayName: "Alex Transfer",
    email: "alex.transfer@demo.edu",
    department: "Media Studies",
  },
};

export async function lookupBorrower(
  db: DataDatabase,
  borrowerId: string,
  options?: { syncFromInstitution?: boolean }
) {
  const [local] = await db
    .select()
    .from(borrowers)
    .where(
      and(eq(borrowers.borrowerId, borrowerId), eq(borrowers.isActive, true))
    )
    .limit(1);

  if (local) {
    return { borrower: local, source: local.source ?? "local" };
  }

  if (options?.syncFromInstitution !== false) {
    const [patronConfig] = await db
      .select()
      .from(integrationConfigs)
      .where(eq(integrationConfigs.integrationType, "oidc_patron"))
      .limit(1);

    if (patronConfig?.isEnabled) {
      const cfg = JSON.parse(patronConfig.configJson) as {
        mode?: string;
        apiBaseUrl?: string;
        apiKey?: string;
      };
      if (cfg.apiBaseUrl && cfg.mode !== "demo") {
        try {
          const res = await fetch(
            `${cfg.apiBaseUrl.replace(/\/$/, "")}/patrons/${encodeURIComponent(borrowerId)}`,
            {
              headers: cfg.apiKey
                ? { Authorization: `Bearer ${cfg.apiKey}` }
                : {},
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              displayName?: string;
              email?: string;
              department?: string;
            };
            const [created] = await db
              .insert(borrowers)
              .values({
                borrowerId,
                displayName: data.displayName ?? borrowerId,
                email: data.email,
                department: data.department,
                institutionalEmail: data.email,
                externalId: borrowerId,
                source: "rest_api",
              })
              .returning();
            if (created)
              return { borrower: created, source: "rest_api" as const };
          }
        } catch {
          /* fall through to demo directory */
        }
      }
    }

    const inst = INSTITUTIONAL_DIRECTORY[borrowerId];
    if (inst) {
      const [created] = await db
        .insert(borrowers)
        .values({
          borrowerId,
          displayName: inst.displayName,
          email: inst.email,
          department: inst.department,
          institutionalEmail: inst.email,
          externalId: borrowerId,
          source: "alma",
        })
        .returning();
      if (created) return { borrower: created, source: "alma" as const };
    }
  }

  return null;
}
