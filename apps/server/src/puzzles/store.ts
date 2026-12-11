import { type Puzzle, type PuzzleAttemptResponse, type PuzzleRatingInfo, puzzleVerdict } from '@chessforall/shared'
import { and, asc, eq, gte, notExists, type SQL, sql } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { DEFAULT_GLICKO, type Glicko, isProvisional, MIN_DEVIATION, rateGame } from '../ratings/glicko2.ts'
import { bucketOf } from './import.ts'

export function toPuzzle(row: Puzzle): Puzzle {
  return { id: row.id, fen: row.fen, moves: row.moves, rating: row.rating, themes: row.themes, gameUrl: row.gameUrl }
}

export interface StoredPuzzleRating extends Glicko {
  attempts: number
}

export function toPuzzleRatingInfo(r: StoredPuzzleRating): PuzzleRatingInfo {
  return {
    rating: Math.round(r.rating),
    deviation: Math.round(r.deviation),
    attempts: r.attempts,
    provisional: isProvisional(r.deviation),
  }
}

export async function loadPuzzleRating(db: AppDb, userId: string): Promise<StoredPuzzleRating | null> {
  const [row] = await db.select().from(schema.puzzleRatings).where(eq(schema.puzzleRatings.userId, userId))
  return row ? { rating: row.rating, deviation: row.deviation, volatility: row.volatility, attempts: row.attempts } : null
}

/** A puzzle with the deviation of its rating, which the API does not show. */
export type RatedPuzzle = Puzzle & { ratingDeviation: number }

export async function getPuzzle(db: AppDb, id: string): Promise<RatedPuzzle | null> {
  if (!/^[A-Za-z0-9-]{1,16}$/.test(id)) return null
  const [row] = await db.select().from(schema.puzzles).where(eq(schema.puzzles.id, id))
  return row ? { ...toPuzzle(row), ratingDeviation: row.ratingDeviation } : null
}

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const randomId = (random: () => number) =>
  Array.from({ length: 5 }, () => ID_CHARS[Math.floor(random() * ID_CHARS.length)]).join('')

/** How many rating buckets (of 50 points) away from the target the search goes. */
const MAX_BUCKET_DISTANCE = 40

/**
 * A puzzle near `rating`, which `userId` (when given) has not tried yet: the
 * nearest rating bucket that still has one, at a random point of its ids.
 * When every puzzle was tried, a tried one comes back. Null without puzzles.
 */
export async function nextPuzzle(
  db: AppDb,
  rating: number,
  userId: string | null,
  random: () => number = Math.random,
): Promise<Puzzle | null> {
  const notTried: SQL | undefined = userId
    ? notExists(
        db
          .select({ one: sql`1` })
          .from(schema.puzzleAttempts)
          .where(and(eq(schema.puzzleAttempts.userId, userId), eq(schema.puzzleAttempts.puzzleId, schema.puzzles.id))),
      )
    : undefined
  const first = async (...conditions: (SQL | undefined)[]) => {
    const [row] = await db
      .select()
      .from(schema.puzzles)
      .where(and(...conditions))
      .orderBy(asc(schema.puzzles.id))
      .limit(1)
    return row
  }

  const target = bucketOf(rating)
  const start = randomId(random)
  for (let distance = 0; distance <= MAX_BUCKET_DISTANCE; distance++) {
    for (const bucket of distance === 0 ? [target] : [target + distance, target - distance]) {
      if (bucket < 0) continue
      const inBucket = eq(schema.puzzles.ratingBucket, bucket)
      const row = (await first(inBucket, gte(schema.puzzles.id, start), notTried)) ?? (await first(inBucket, notTried))
      if (row) return toPuzzle(row)
    }
  }
  const any = (await first(notTried)) ?? (await first())
  return any ? toPuzzle(any) : null
}

/**
 * Judges an attempt and, for the first attempt of a member, updates the puzzle
 * rating in one transaction (the puzzle is the opponent: solved is a win).
 * Guests' first attempts are stored so the puzzle is not shown again, without
 * a rating. Visitors without a session only get the verdict.
 */
export async function recordAttempt(
  db: AppDb,
  user: { id: string; isGuest: boolean } | null,
  puzzle: RatedPuzzle,
  played: readonly string[],
): Promise<PuzzleAttemptResponse> {
  const solved = puzzleVerdict(puzzle, played) === 'solved'
  if (!user) return { solved, rating: null, ratingDiff: null }

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(schema.puzzleAttempts)
      .values({ userId: user.id, puzzleId: puzzle.id, solved })
      .onConflictDoNothing()
      .returning({ userId: schema.puzzleAttempts.userId })
    if (user.isGuest) return { solved, rating: null, ratingDiff: null }

    const [row] = await tx
      .select()
      .from(schema.puzzleRatings)
      .where(eq(schema.puzzleRatings.userId, user.id))
      .for('update')
    const current: StoredPuzzleRating = row
      ? { rating: row.rating, deviation: row.deviation, volatility: row.volatility, attempts: row.attempts }
      : { ...DEFAULT_GLICKO, attempts: 0 }
    if (!inserted) return { solved, rating: row ? toPuzzleRatingInfo(current) : null, ratingDiff: null }

    const opponent: Glicko = {
      rating: puzzle.rating,
      deviation: Math.max(MIN_DEVIATION, puzzle.ratingDeviation),
      volatility: DEFAULT_GLICKO.volatility,
    }
    const next: StoredPuzzleRating = { ...rateGame(current, opponent, solved ? 1 : 0), attempts: current.attempts + 1 }
    const values = { rating: next.rating, deviation: next.deviation, volatility: next.volatility, attempts: next.attempts }
    await tx
      .insert(schema.puzzleRatings)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: schema.puzzleRatings.userId, set: { ...values, updatedAt: new Date() } })
    const ratingDiff = Math.round(next.rating) - Math.round(current.rating)
    await tx
      .update(schema.puzzleAttempts)
      .set({ ratingDiff })
      .where(and(eq(schema.puzzleAttempts.userId, user.id), eq(schema.puzzleAttempts.puzzleId, puzzle.id)))
    return { solved, rating: toPuzzleRatingInfo(next), ratingDiff }
  })
}
