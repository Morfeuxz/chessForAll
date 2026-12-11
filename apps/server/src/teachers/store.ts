import type {
  TeacherApplication,
  TeacherApplicationRequest,
  TeacherInfo,
  TeacherLanguage,
  TeacherStatus,
} from '@chessforall/shared'
import { and, asc, eq } from 'drizzle-orm'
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
  return { bio: row.bio, languages: row.languages as TeacherLanguage[], since: (row.decidedAt ?? row.createdAt).toISOString() }
}

/** Approved teachers, oldest first. */
export async function listTeachers(db: AppDb): Promise<TeacherInfo[]> {
  const rows = await db
    .select({ teacher: schema.teachers, user: schema.users })
    .from(schema.teachers)
    .innerJoin(schema.users, eq(schema.users.id, schema.teachers.userId))
    .where(eq(schema.teachers.status, 'approved'))
    .orderBy(asc(schema.teachers.decidedAt))
  return rows.map(({ teacher, user }) => ({
    username: user.displayUsername ?? user.username ?? user.name,
    bio: teacher.bio,
    languages: teacher.languages as TeacherLanguage[],
    since: (teacher.decidedAt ?? teacher.createdAt).toISOString(),
  }))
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
