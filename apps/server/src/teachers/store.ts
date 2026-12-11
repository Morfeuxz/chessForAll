import type {
  ClassReview,
  TeacherStats,
  TeacherApplication,
  TeacherApplicationRequest,
  TeacherInfo,
  TeacherLanguage,
  TeacherStatus,
} from '@chessforall/shared'
import { and, asc, avg, count, desc, eq, isNotNull, sql } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'

type Row = typeof schema.teachers.$inferSelect

function toApplication(row: Row): TeacherApplication {
  return {
    status: row.status as TeacherStatus,
    bio: row.bio,
    languages: row.languages as TeacherLanguage[],
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    note: row.note,
  }
}

export async function getApplication(db: AppDb, userId: string): Promise<TeacherApplication | null> {
  const [row] = await db.select().from(schema.teachers).where(eq(schema.teachers.userId, userId))
  return row ? toApplication(row) : null
}

/**
 * Sends or updates an application. A teacher who edits the bio stays a
 * teacher; a pending or rejected application goes back to pending.
 */
export async function apply(db: AppDb, userId: string, request: TeacherApplicationRequest): Promise<TeacherApplication> {
  const bio = request.bio.trim()
  const current = await getApplication(db, userId)
  const now = new Date()
  if (!current) {
    const [row] = await db.insert(schema.teachers).values({ userId, bio, languages: request.languages }).returning()
    return toApplication(row!)
  }
  const approved = current.status === 'approved'
  const [row] = await db
    .update(schema.teachers)
    .set({
      bio,
      languages: request.languages,
      updatedAt: now,
      ...(approved ? {} : { status: 'pending', note: null, decidedAt: null }),
    })
    .where(eq(schema.teachers.userId, userId))
    .returning()
  return toApplication(row!)
}

/** A moderator's decision (command line for now: pnpm db:teachers). */
export async function decide(db: AppDb, userId: string, status: 'approved' | 'rejected', note: string | null = null): Promise<boolean> {
  const rows = await db
    .update(schema.teachers)
    .set({ status, note, decidedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.teachers.userId, userId))
    .returning({ userId: schema.teachers.userId })
  return rows.length > 0
}

/** The member's teacher card, when they are an approved teacher. */
export async function teacherOf(db: AppDb, userId: string): Promise<Omit<TeacherInfo, 'username'> | null> {
  const [row] = await db
    .select()
    .from(schema.teachers)
    .where(and(eq(schema.teachers.userId, userId), eq(schema.teachers.status, 'approved')))
  if (!row) return null
  return {
    bio: row.bio,
    languages: row.languages as TeacherLanguage[],
    since: (row.decidedAt ?? row.createdAt).toISOString(),
    stats: await teacherStats(db, userId),
  }
}

/** Approved teachers, oldest first. */
export async function listTeachers(db: AppDb): Promise<TeacherInfo[]> {
  const rows = await db
    .select({ teacher: schema.teachers, user: schema.users })
    .from(schema.teachers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teachers.userId))
    .where(eq(schema.teachers.status, 'approved'))
    .orderBy(asc(schema.teachers.decidedAt))
  return Promise.all(
    rows.map(async ({ teacher, user }) => ({
      username: user.displayUsername ?? user.username ?? user.name,
      bio: teacher.bio,
      languages: teacher.languages as TeacherLanguage[],
      since: (teacher.decidedAt ?? teacher.createdAt).toISOString(),
      stats: await teacherStats(db, teacher.userId),
    })),
  )
}

/** Applications with the member's name, for the moderators' command line. */
export async function listApplications(db: AppDb, status: TeacherStatus) {
  return db
    .select({
      username: schema.users.username,
      email: schema.users.email,
      bio: schema.teachers.bio,
      languages: schema.teachers.languages,
      createdAt: schema.teachers.createdAt,
      userId: schema.teachers.userId,
    })
    .from(schema.teachers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teachers.userId))
    .where(eq(schema.teachers.status, status))
    .orderBy(asc(schema.teachers.createdAt))
}

/** Hours count at most this much per class, so a room left open does not inflate them. */
const MAX_HOURS_PER_CLASS = 4

/** Classes given, hours taught and the average review. */
export async function teacherStats(db: AppDb, userId: string): Promise<TeacherStats> {
  const [given] = await db
    .select({
      classes: count(),
      seconds: sql<number>`coalesce(sum(least(extract(epoch from ${schema.classes.endedAt} - ${schema.classes.startedAt}), ${MAX_HOURS_PER_CLASS * 3600})), 0)`.mapWith(Number),
    })
    .from(schema.classes)
    .where(and(eq(schema.classes.teacherId, userId), eq(schema.classes.status, 'ended'), isNotNull(schema.classes.startedAt)))
  const [reviews] = await db
    .select({ n: count(), average: avg(schema.classReviews.rating) })
    .from(schema.classReviews)
    .where(eq(schema.classReviews.teacherId, userId))
  const n = reviews?.n ?? 0
  return {
    classes: given?.classes ?? 0,
    hours: Math.round(((given?.seconds ?? 0) / 3600) * 10) / 10,
    rating: n > 0 ? Math.round(Number(reviews!.average) * 10) / 10 : null,
    reviews: n,
  }
}

/** The latest reviews of a teacher. */
export async function teacherReviews(db: AppDb, userId: string, limit = 20): Promise<ClassReview[]> {
  const rows = await db
    .select({ r: schema.classReviews, title: schema.classes.title })
    .from(schema.classReviews)
    .innerJoin(schema.classes, eq(schema.classes.id, schema.classReviews.classId))
    .where(eq(schema.classReviews.teacherId, userId))
    .orderBy(desc(schema.classReviews.createdAt))
    .limit(limit)
  return rows.map(({ r, title }) => ({ rating: r.rating, comment: r.comment, createdAt: r.createdAt.toISOString(), classTitle: title }))
}
