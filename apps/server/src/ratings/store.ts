import type { Color, RatingDiff, RatingInfo, Speed } from '@chessforall/shared'
import { and, eq, inArray } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { DEFAULT_GLICKO, type Glicko, isProvisional, rateGame } from './glicko2.ts'

export interface StoredRating extends Glicko {
  games: number
}

const fresh = (): StoredRating => ({ ...DEFAULT_GLICKO, games: 0 })

/** Ratings of these users in one speed; users without games get the default. */
export async function loadRatings(db: AppDb, userIds: string[], speed: Speed): Promise<Map<string, StoredRating>> {
  const result = new Map<string, StoredRating>(userIds.map((id) => [id, fresh()]))
  if (userIds.length === 0) return result
  const rows = await db
    .select()
    .from(schema.ratings)
    .where(and(inArray(schema.ratings.userId, userIds), eq(schema.ratings.speed, speed)))
  for (const row of rows) {
    result.set(row.userId, { rating: row.rating, deviation: row.deviation, volatility: row.volatility, games: row.games })
  }
  return result
}

export function toRatingInfo(speed: Speed, r: StoredRating): RatingInfo {
  return {
    speed,
    rating: Math.round(r.rating),
    deviation: Math.round(r.deviation),
    games: r.games,
    provisional: isProvisional(r.deviation),
  }
}

export async function userRatings(db: AppDb, userId: string): Promise<RatingInfo[]> {
  const rows = await db.select().from(schema.ratings).where(eq(schema.ratings.userId, userId))
  return rows.map((row) => toRatingInfo(row.speed, row))
}

export interface RatedGame {
  id: string
  whiteId: string
  blackId: string
  speed: Speed
  /** null for a draw. */
  winner: Color | null
}

/**
 * Updates both players' ratings after a rated game and stores the change on the
 * game, all in one transaction. Answers the change of each rounded rating.
 */
export async function applyRatedGame(db: AppDb, game: RatedGame): Promise<RatingDiff> {
  return db.transaction(async (tx) => {
    const { whiteId, blackId, speed } = game
    const rows = await tx
      .select()
      .from(schema.ratings)
      .where(and(inArray(schema.ratings.userId, [whiteId, blackId]), eq(schema.ratings.speed, speed)))
      .for('update')
    const current = (id: string): StoredRating => {
      const row = rows.find((r) => r.userId === id)
      return row ? { rating: row.rating, deviation: row.deviation, volatility: row.volatility, games: row.games } : fresh()
    }
    const white = current(whiteId)
    const black = current(blackId)
    const whiteScore = game.winner === 'white' ? 1 : game.winner === 'black' ? 0 : 0.5
    const next = {
      white: { ...rateGame(white, black, whiteScore), games: white.games + 1 },
      black: { ...rateGame(black, white, 1 - whiteScore), games: black.games + 1 },
    }

    for (const [userId, r] of [
      [whiteId, next.white],
      [blackId, next.black],
    ] as const) {
      const values = { rating: r.rating, deviation: r.deviation, volatility: r.volatility, games: r.games }
      await tx
        .insert(schema.ratings)
        .values({ userId, speed, ...values })
        .onConflictDoUpdate({ target: [schema.ratings.userId, schema.ratings.speed], set: { ...values, updatedAt: new Date() } })
    }

    const diff: RatingDiff = {
      white: Math.round(next.white.rating) - Math.round(white.rating),
      black: Math.round(next.black.rating) - Math.round(black.rating),
    }
    await tx
      .update(schema.games)
      .set({
        whiteRating: Math.round(white.rating),
        blackRating: Math.round(black.rating),
        whiteRatingDiff: diff.white,
        blackRatingDiff: diff.black,
      })
      .where(eq(schema.games.id, game.id))
    return diff
  })
}
