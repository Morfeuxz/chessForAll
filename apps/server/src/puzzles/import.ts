import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { STARTER_PUZZLES } from './starter.ts'

export type PuzzleRow = typeof schema.puzzles.$inferInsert

/** The open puzzle database of Lichess (CC0), about 300 MB compressed. */
export const LICHESS_PUZZLES_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'

export const bucketOf = (rating: number) => Math.floor(rating / 50)

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

/**
 * One line of the Lichess CSV:
 * PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags
 * Answers null for the header and for lines that do not look right.
 */
export function parseLichessLine(line: string): PuzzleRow | null {
  const cols = line.trim().split(',')
  if (cols.length < 9) return null
  const [id, fen, moves, rating, deviation, popularity, plays, themes, gameUrl, openingTags] = cols
  const moveList = (moves ?? '').split(' ').filter(Boolean)
  const numbers = [rating, deviation, popularity, plays].map(Number)
  if (
    !id ||
    !/^[A-Za-z0-9]{1,16}$/.test(id) ||
    (fen ?? '').split(' ').length !== 6 ||
    moveList.length < 2 ||
    !moveList.every((m) => UCI.test(m)) ||
    !numbers.every(Number.isInteger)
  ) {
    return null
  }
  const [r, rd, pop, n] = numbers as [number, number, number, number]
  return {
    id,
    fen: fen!,
    moves: moveList,
    rating: r,
    ratingDeviation: rd,
    ratingBucket: bucketOf(r),
    popularity: pop,
    plays: n,
    themes: (themes ?? '').split(' ').filter(Boolean),
    gameUrl: gameUrl || null,
    openingTags: (openingTags ?? '').split(' ').filter(Boolean),
    source: 'lichess',
  }
}

export interface ImportOptions {
  /** Stop after this many puzzles were read and accepted. */
  limit?: number
  /** Skip puzzles players rated below this (Lichess popularity, -100 to 100). */
  minPopularity?: number
  /** Skip puzzles played fewer times than this (their rating is less reliable). */
  minPlays?: number
  batchSize?: number
  onProgress?: (accepted: number) => void
}

/**
 * Imports puzzles from the lines of the Lichess CSV. Puzzles already in the
 * database are left as they are, so the import can be run again. Answers how
 * many lines were accepted.
 */
export async function importLichessPuzzles(
  db: AppDb,
  lines: AsyncIterable<string> | Iterable<string>,
  options: ImportOptions = {},
): Promise<number> {
  const { limit = Infinity, minPopularity = -100, minPlays = 0, batchSize = 1000, onProgress } = options
  let batch: PuzzleRow[] = []
  let accepted = 0
  const flush = async () => {
    if (batch.length === 0) return
    await db.insert(schema.puzzles).values(batch).onConflictDoNothing()
    batch = []
    onProgress?.(accepted)
  }
  for await (const line of lines) {
    if (accepted >= limit) break
    const row = parseLichessLine(line)
    if (!row || row.popularity! < minPopularity || row.plays! < minPlays) continue
    batch.push(row)
    accepted++
    if (batch.length >= batchSize) await flush()
  }
  await flush()
  return accepted
}

/** Adds the starter set (kept as is when already there). */
export async function importStarterPuzzles(db: AppDb): Promise<number> {
  await db
    .insert(schema.puzzles)
    .values(
      STARTER_PUZZLES.map((p) => ({
        ...p,
        ratingDeviation: 100,
        ratingBucket: bucketOf(p.rating),
        source: 'chessforall',
      })),
    )
    .onConflictDoNothing()
  return STARTER_PUZZLES.length
}
