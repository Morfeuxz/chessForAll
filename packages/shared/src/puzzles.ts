import { Chess } from 'chess.js'

/**
 * A tactics puzzle, in the format of the open Lichess puzzle database (CC0):
 * `fen` is the position before the opponent's move, `moves[0]` is that move and
 * the solver plays `moves[1]`, `moves[3]`... The solver is the side to move after
 * `moves[0]`.
 */
export interface Puzzle {
  id: string
  fen: string
  /** UCI moves: the opponent's move first, then the solution alternating with replies. */
  moves: string[]
  rating: number
  /** e.g. "mateIn2", "fork", "endgame". */
  themes: string[]
  /** Game the puzzle came from, when there is one. */
  gameUrl: string | null
}

/** Puzzle rating of a user (Glicko-2, like the game ratings). */
export interface PuzzleRatingInfo {
  rating: number
  deviation: number
  /** Puzzles that counted for the rating. */
  attempts: number
  provisional: boolean
}

/**
 * GET /api/puzzles/next (a puzzle near the user's puzzle rating, not tried
 * before) and GET /api/puzzles/:id. `rating` is the user's puzzle rating, null
 * for guests and visitors without a session.
 */
export interface PuzzleResponse {
  puzzle: Puzzle
  rating: PuzzleRatingInfo | null
}

/** POST /api/puzzles/:id/attempt: the moves the solver played, in UCI, up to the first wrong one. */
export interface PuzzleAttemptRequest {
  moves: string[]
}

export interface PuzzleAttemptResponse {
  solved: boolean
  /** The user's puzzle rating after the attempt; null for guests and visitors. */
  rating: PuzzleRatingInfo | null
  /** Change of the rounded rating; null when the attempt did not count (repeated, guest). */
  ratingDiff: number | null
}

/** At most this many solver moves are accepted in an attempt. */
export const MAX_PUZZLE_MOVES = 32

/**
 * Judges the solver's moves so far:
 * - `solved`: the whole solution was played, or a move gave checkmate;
 * - `correct`: every move matches the solution so far, more moves are needed;
 * - `wrong`: a move is not the solution (or is not legal).
 * A checkmate other than the expected move also solves it, as on most sites.
 */
export function puzzleVerdict(puzzle: Pick<Puzzle, 'fen' | 'moves'>, played: readonly string[]): 'solved' | 'correct' | 'wrong' {
  let chess: Chess
  try {
    chess = new Chess(puzzle.fen)
    chess.move(puzzle.moves[0] ?? '')
  } catch {
    return 'wrong'
  }
  for (const [i, uci] of played.entries()) {
    const expected = puzzle.moves[1 + i * 2]
    if (expected === undefined) return 'wrong'
    try {
      chess.move(uciMove(uci))
    } catch {
      return 'wrong'
    }
    if (chess.isCheckmate()) return 'solved'
    if (uci !== expected) return 'wrong'
    const reply = puzzle.moves[2 + i * 2]
    if (reply === undefined) return 'solved'
    try {
      chess.move(uciMove(reply))
    } catch {
      return 'wrong'
    }
  }
  return 'correct'
}

/** chess.js move object from a UCI string such as "e7e8q". */
export function uciMove(uci: string): { from: string; to: string; promotion?: string } {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error(`Invalid UCI move: ${uci}`)
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci.length === 5 ? { promotion: uci[4] } : {}) }
}
