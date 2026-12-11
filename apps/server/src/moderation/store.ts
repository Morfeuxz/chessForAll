import { type BlockedUser, REPORT_REASONS, REPORTS_PER_DAY, type ReportReason } from '@chessforall/shared'
import { and, count, eq, gt, inArray, isNull, or } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { removeFriendship } from '../friends/store.ts'
import { newGameId } from '../games/ids.ts'

/** Whether either of the two blocked the other. */
export async function eitherBlocked(db: AppDb, a: string, b: string): Promise<boolean> {
  const [row] = await db
    .select({ one: schema.blocks.userId })
    .from(schema.blocks)
    .where(
      or(
        and(eq(schema.blocks.userId, a), eq(schema.blocks.blockedId, b)),
        and(eq(schema.blocks.userId, b), eq(schema.blocks.blockedId, a)),
      ),
    )
    .limit(1)
  return row !== undefined
}

export async function hasBlocked(db: AppDb, me: string, other: string): Promise<boolean> {
  const [row] = await db
    .select({ one: schema.blocks.userId })
    .from(schema.blocks)
    .where(and(eq(schema.blocks.userId, me), eq(schema.blocks.blockedId, other)))
  return row !== undefined
}

/** Blocks a member; a friendship or request between them ends. */
export async function block(db: AppDb, me: string, other: string): Promise<void> {
  await db.insert(schema.blocks).values({ userId: me, blockedId: other }).onConflictDoNothing()
  await removeFriendship(db, me, other)
}

export async function unblock(db: AppDb, me: string, other: string): Promise<void> {
  await db.delete(schema.blocks).where(and(eq(schema.blocks.userId, me), eq(schema.blocks.blockedId, other)))
}

export async function listBlocked(db: AppDb, me: string): Promise<BlockedUser[]> {
  const rows = await db.select().from(schema.blocks).where(eq(schema.blocks.userId, me))
  if (rows.length === 0) return []
  const users = await db
    .select()
    .from(schema.users)
    .where(
      inArray(
        schema.users.id,
        rows.map((r) => r.blockedId),
      ),
    )
  const nameOf = new Map(users.map((u) => [u.id, u.displayUsername ?? u.username ?? u.name]))
  return rows
    .map((r) => ({ id: r.blockedId, username: nameOf.get(r.blockedId) ?? '?', at: r.createdAt.toISOString() }))
    .sort((a, b) => a.username.localeCompare(b.username))
}

export const isReportReason = (value: unknown): value is ReportReason =>
  typeof value === 'string' && (REPORT_REASONS as readonly string[]).includes(value)

/**
 * Stores a report. The same open report (reporter, player and game) is not
 * stored twice. Answers null when the reporter already sent REPORTS_PER_DAY
 * reports in the last 24 hours.
 */
export async function createReport(
  db: AppDb,
  report: {
    reporterId: string
    reportedId: string
    gameId: string | null
    classId?: string | null
    reason: ReportReason
    details: string
  },
  now = new Date(),
): Promise<{ id: string } | null> {
  const [same] = await db
    .select({ id: schema.reports.id })
    .from(schema.reports)
    .where(
      and(
        eq(schema.reports.reporterId, report.reporterId),
        eq(schema.reports.reportedId, report.reportedId),
        eq(schema.reports.status, 'open'),
        report.gameId ? eq(schema.reports.gameId, report.gameId) : isNull(schema.reports.gameId),
        report.classId ? eq(schema.reports.classId, report.classId) : isNull(schema.reports.classId),
        eq(schema.reports.reason, report.reason),
      ),
    )
    .limit(1)
  if (same) return same

  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const [recent] = await db
    .select({ n: count() })
    .from(schema.reports)
    .where(and(eq(schema.reports.reporterId, report.reporterId), gt(schema.reports.createdAt, dayAgo)))
  if ((recent?.n ?? 0) >= REPORTS_PER_DAY) return null

  const id = newGameId()
  await db.insert(schema.reports).values({ id, ...report, createdAt: now })
  return { id }
}
