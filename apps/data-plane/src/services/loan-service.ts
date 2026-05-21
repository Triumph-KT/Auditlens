import { eq, and, gte, lte, desc, sql } from "drizzle-orm";
import type { DataDatabase } from "@auditlens/data-db";
import {
  activeLoans,
  loanExtensions,
  auditRecords,
  assets,
  itemFamilies,
} from "@auditlens/data-db";
import { extendLoanSchema } from "@auditlens/shared";

export async function extendLoan(
  db: DataDatabase,
  assetTag: string,
  input: unknown,
  extendedBy: string
) {
  const parsed = extendLoanSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten(), status: 400 as const };
  }

  const [loan] = await db
    .select()
    .from(activeLoans)
    .where(
      and(eq(activeLoans.assetTag, assetTag), eq(activeLoans.isActive, true))
    )
    .limit(1);

  if (!loan) return { error: "No active loan", status: 404 as const };

  const newDue = new Date(parsed.data.newDueAt);
  const prevDue = loan.dueAt;

  await db.insert(loanExtensions).values({
    loanId: loan.id,
    previousDueAt: prevDue,
    newDueAt: newDue,
    extendedBy,
    reason: parsed.data.reason,
  });

  const [updated] = await db
    .update(activeLoans)
    .set({
      dueAt: newDue,
      extensionCount: loan.extensionCount + 1,
      updatedAt: new Date(),
    })
    .where(eq(activeLoans.id, loan.id))
    .returning();

  return { loan: updated };
}

export async function getTimelineByAsset(
  db: DataDatabase,
  assetTag: string,
  from: Date,
  to: Date
) {
  const records = await db
    .select()
    .from(auditRecords)
    .where(
      and(
        eq(auditRecords.assetTag, assetTag),
        gte(auditRecords.createdAt, from),
        lte(auditRecords.createdAt, to)
      )
    )
    .orderBy(desc(auditRecords.createdAt));

  const [loan] = await db
    .select()
    .from(activeLoans)
    .where(eq(activeLoans.assetTag, assetTag))
    .limit(1);

  const extensions = loan
    ? await db
        .select()
        .from(loanExtensions)
        .where(eq(loanExtensions.loanId, loan.id))
        .orderBy(desc(loanExtensions.createdAt))
    : [];

  return { assetTag, records, activeLoan: loan ?? null, extensions };
}

export async function getTimelineByUser(
  db: DataDatabase,
  borrowerId: string,
  from: Date,
  to: Date,
  page: number,
  pageSize: number
) {
  const offset = (page - 1) * pageSize;
  const records = await db
    .select()
    .from(auditRecords)
    .where(
      and(
        eq(auditRecords.borrowerId, borrowerId),
        gte(auditRecords.createdAt, from),
        lte(auditRecords.createdAt, to)
      )
    )
    .orderBy(desc(auditRecords.createdAt))
    .limit(pageSize)
    .offset(offset);

  const loans = await db
    .select()
    .from(activeLoans)
    .where(eq(activeLoans.borrowerId, borrowerId));

  return { borrowerId, records, activeLoans: loans, page, pageSize };
}

export async function getFleetOverview(
  db: DataDatabase,
  page: number,
  pageSize: number
) {
  const offset = (page - 1) * pageSize;
  const rows = await db
    .select({
      asset: assets,
      familyName: itemFamilies.name,
      loan: activeLoans,
    })
    .from(assets)
    .innerJoin(itemFamilies, eq(assets.familyId, itemFamilies.id))
    .leftJoin(
      activeLoans,
      and(
        eq(activeLoans.assetTag, assets.assetTag),
        eq(activeLoans.isActive, true)
      )
    )
    .where(eq(assets.isActive, true))
    .orderBy(assets.assetTag)
    .limit(pageSize)
    .offset(offset);

  return { fleet: rows, page, pageSize };
}

export async function getActivityHeatmap(db: DataDatabase, from: Date, to: Date) {
  const rows = await db
    .select({
      day: sql<string>`date_trunc('day', ${auditRecords.createdAt})::date::text`,
      auditType: auditRecords.auditType,
      count: sql<number>`count(*)::int`,
    })
    .from(auditRecords)
    .where(
      and(
        gte(auditRecords.createdAt, from),
        lte(auditRecords.createdAt, to)
      )
    )
    .groupBy(
      sql`date_trunc('day', ${auditRecords.createdAt})`,
      auditRecords.auditType
    );

  return { series: rows, from: from.toISOString(), to: to.toISOString() };
}

export async function getHourlyActivity(db: DataDatabase, from: Date, to: Date) {
  const rows = await db
    .select({
      hour: sql<number>`extract(hour from ${auditRecords.createdAt})::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(auditRecords)
    .where(
      and(
        gte(auditRecords.createdAt, from),
        lte(auditRecords.createdAt, to)
      )
    )
    .groupBy(sql`extract(hour from ${auditRecords.createdAt})`);

  return { hourly: rows };
}
