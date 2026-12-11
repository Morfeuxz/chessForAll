import type { PublicProfileResponse } from '@chessforall/shared'
import { and, count, eq, isNull, notInArray, or, sql } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { loadPuzzleRating, toPuzzleRatingInfo } from '../puzzles/store.ts'
import { userRatings } from '../ratings/store.ts'
import { teacherOf } from '../teachers/store.ts'

const UNFINISHED = ['waiting', 'started', 'aborted'] as const

/** A member by username (any case); null for unknown names and guests. */
export async function findMember(db: AppDb, username: string): Promise<{ id: string; username: string; createdAt: Date } | null> {
  if (!/^[A-Za-z0-9_.]{1,32}$/.test(username)) return null
  const [row] = await db
    .select()
    .from(schema.users)
    .where(and(eq(schema.users.username, username.toLowerCase()), eq(schema.users.isAnonymous, false)))
  if (!row) return null
  return { id: row.id, username: row.displayUsername ?? row.username ?? row.name, createdAt: row.createdAt }
}

export async function publicProfile(db: AppDb, username: string): Promise<PublicProfileResponse | null> {
  const member = await findMember(db, username)
  if (!member) return null
  const { id } = member
  const mine = or(eq(schema.games.whiteId, id), eq(schema.games.blackId, id))
  const [stats] = await db
    .select({
      games: count(),
      wins: sql<number>`count(*) filter (where (${schema.games.winner} = 'white' and ${schema.games.whiteId} = ${id}) or (${schema.games.winner} = 'black' and ${schema.games.blackId} = ${id}))`.mapWith(Number),
      draws: sql<number>`count(*) filter (where ${isNull(schema.games.winner)})`.mapWith(Number),
    })
    .from(schema.games)
    .where(and(mine, notInArray(schema.games.status, [...UNFINISHED])))
  const games = stats?.games ?? 0
  const wins = stats?.wins ?? 0
  const draws = stats?.draws ?? 0
  const puzzle = await loadPuzzleRating(db, id)
  return {
    user: { id, username: member.username, createdAt: member.createdAt.toISOString() },
    ratings: await userRatings(db, id),
    puzzle: puzzle ? toPuzzleRatingInfo(puzzle) : null,
    stats: { games, wins, losses: games - wins - draws, draws },
    friendship: null,
    blocked: false,
    teacher: await teacherOf(db, id),
  }
}
