import { findLesson, type LessonProgress } from '@chessforall/shared'
import { eq, sql } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import { lessonProgress } from '../db/schema.ts'

/** Progress of a user in every lesson started, for lessons that still exist. */
export async function listProgress(db: AppDb, userId: string): Promise<LessonProgress[]> {
  const rows = await db.select().from(lessonProgress).where(eq(lessonProgress.userId, userId))
  return rows.flatMap((row) => {
    const lesson = findLesson(row.lessonId)
    if (!lesson) return []
    const step = Math.min(row.step, lesson.steps.length)
    return [{ lessonId: row.lessonId, step, completed: row.completedAt !== null }]
  })
}

/**
 * Saves that the user finished `step` steps of a lesson. Progress never goes
 * back: doing a lesson again keeps the furthest step and the completion.
 */
export async function saveProgress(db: AppDb, userId: string, lessonId: string, step: number): Promise<LessonProgress> {
  const lesson = findLesson(lessonId)
  if (!lesson) throw new Error(`Unknown lesson ${lessonId}`)
  const completedAt = step >= lesson.steps.length ? new Date() : null
  const [row] = await db
    .insert(lessonProgress)
    .values({ userId, lessonId, step, completedAt })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: {
        step: sql`greatest(${lessonProgress.step}, excluded.step)`,
        completedAt: sql`coalesce(${lessonProgress.completedAt}, excluded.completed_at)`,
        updatedAt: new Date(),
      },
    })
    .returning()
  return { lessonId, step: Math.min(row!.step, lesson.steps.length), completed: row!.completedAt !== null }
}
