import { eq, and } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import { borrowers } from "@auditlens/data-db";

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
