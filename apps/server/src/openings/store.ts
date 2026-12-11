import {
  EXPLORER_MAX_MOVES,
  EXPLORER_MAX_PLIES,
  type ExplorerResponse,
  GAME_STATUSES,
  type GameStatus,
  positionKey,
  STANDARD_START_FEN,
} from '@chessforall/shared'
import { Chess } from 'chess.js'
import { and, desc, eq, inArray, notInArray, sql } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import { games, openingGames, openingMoves } from '../db/schema.ts'
import { openingName } from './names.ts'

/** Statuses of a game that was really played to the end. */
const FINISHED: GameStatus[] = GAME_STATUSES.filter((s) => s !== 'waiting' && s !== 'started' && s !== 'aborted')

interface ExplorerGame {
  id: string
  initialFen: string
  moves: string[]
  status: GameStatus
  winner: 'white' | 'black' | null
}

/** Finished games from the standard start count; aborted ones and other starts do not. */
export function countsInExplorer(game: ExplorerGame): boolean {
  return FINISHED.includes(game.status) && game.initialFen === STANDARD_START_FEN && game.moves.length > 0
}

/**
 * The (position, move) pairs of a game's first plies, each once: a game that
 * repeats a position counts one time for it.
 */
export function explorerSteps(moves: string[]): { position: string; uci: string; san: string }[] {
  const chess = new Chess()
  const seen = new Set<string>()
  const steps: { position: string; uci: string; san: string }[] = []
  for (const uci of moves.slice(0, EXPLORER_MAX_PLIES)) {
    const position = positionKey(chess.fen())
    let san: string
    try {
      san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
    } catch {
      break
    }
    const key = `${position}|${uci}`
    if (seen.has(key)) continue
    seen.add(key)
    steps.push({ position, uci, san })
  }
  return steps
}

/** Adds a finished game to the explorer. Safe to call twice: a game is counted once. */
export async function addGameToExplorer(db: AppDb, game: ExplorerGame): Promise<boolean> {
  if (!countsInExplorer(game)) return false
  const steps = explorerSteps(game.moves)
  if (steps.length === 0) return false
  const result = { white: game.winner === 'white' ? 1 : 0, black: game.winner === 'black' ? 1 : 0 }
  const draws = game.winner === null ? 1 : 0
  return db.transaction(async (tx) => {
    const claimed = await tx
      .insert(openingGames)
      .values({ gameId: game.id })
      .onConflictDoNothing()
      .returning({ gameId: openingGames.gameId })
    if (claimed.length === 0) return false
    await tx
      .insert(openingMoves)
      .values(steps.map((step) => ({ ...step, white: result.white, draws, black: result.black })))
      .onConflictDoUpdate({
        target: [openingMoves.position, openingMoves.uci],
        set: {
          white: sql`${openingMoves.white} + excluded.white`,
          draws: sql`${openingMoves.draws} + excluded.draws`,
          black: sql`${openingMoves.black} + excluded.black`,
        },
      })
    return true
  })
}

/** Counts every finished game not yet in the explorer (first start, or after `db:openings`). */
export async function backfillExplorer(db: AppDb, batch = 500): Promise<number> {
  let added = 0
  for (;;) {
    const counted = db.select({ id: openingGames.gameId }).from(openingGames)
    const rows = await db
      .select({
        id: games.id,
        initialFen: games.initialFen,
        moves: games.moves,
        status: games.status,
        winner: games.winner,
      })
      .from(games)
      .where(
        and(
          inArray(games.status, FINISHED),
          eq(games.initialFen, STANDARD_START_FEN),
          notInArray(games.id, counted),
        ),
      )
      .limit(batch)
    let progressed = false
    for (const row of rows) {
      if (await addGameToExplorer(db, row)) {
        added += 1
        progressed = true
      }
    }
    if (rows.length < batch || !progressed) return added
  }
}

/** What the platform played from a position. */
export async function explore(db: AppDb, fen: string): Promise<ExplorerResponse> {
  const position = positionKey(fen)
  const rows = await db
    .select()
    .from(openingMoves)
    .where(eq(openingMoves.position, position))
    .orderBy(desc(sql`${openingMoves.white} + ${openingMoves.draws} + ${openingMoves.black}`), openingMoves.uci)
  const totals = { white: 0, draws: 0, black: 0 }
  for (const row of rows) {
    totals.white += row.white
    totals.draws += row.draws
    totals.black += row.black
  }
  const moves = rows.slice(0, EXPLORER_MAX_MOVES).map((row) => {
    const chess = new Chess(fen)
    let opening = null
    try {
      chess.move({ from: row.uci.slice(0, 2), to: row.uci.slice(2, 4), promotion: row.uci[4] })
      opening = openingName(chess.fen())
    } catch {
      // A stored move that is illegal here would be a bug; show it without a name.
    }
    return { uci: row.uci, san: row.san, white: row.white, draws: row.draws, black: row.black, opening }
  })
  return { position, opening: openingName(fen), ...totals, moves }
}
