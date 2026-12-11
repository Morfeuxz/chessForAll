import { type AgeGroup, type AgeResponse, ageGroup } from '@chessforall/shared'
import { eq } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'

export async function loadAge(db: AppDb, userId: string): Promise<AgeResponse> {
  const [row] = await db.select().from(schema.memberAges).where(eq(schema.memberAges.userId, userId))
  const birthYear = row?.birthYear ?? null
  return { birthYear, ageGroup: ageGroup(birthYear) }
}

export async function ageGroupOf(db: AppDb, userId: string): Promise<AgeGroup> {
  return (await loadAge(db, userId)).ageGroup
}

/** Saves the birth year once; returns false when it was already set (only moderation changes it). */
export async function setBirthYear(db: AppDb, userId: string, birthYear: number): Promise<boolean> {
  const rows = await db
    .insert(schema.memberAges)
    .values({ userId, birthYear })
    .onConflictDoNothing()
    .returning({ userId: schema.memberAges.userId })
  return rows.length > 0
}
