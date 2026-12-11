/** Name of an opening, from the open lichess-org/chess-openings data (CC0). */
export interface OpeningName {
  /** ECO code, such as C50. */
  eco: string
  name: string
}

/** One move played from a position, with the results of the games that went on with it. */
export interface ExplorerMove {
  uci: string
  san: string
  white: number
  draws: number
  black: number
  /** Opening reached by playing this move, when it has a name. */
  opening: OpeningName | null
}

/** GET /api/openings?fen=... */
export interface ExplorerResponse {
  /** Position key of the asked position (see positionKey). */
  position: string
  /** Most specific named opening for this position, if any. */
  opening: OpeningName | null
  /** Results of every game that reached this position. */
  white: number
  draws: number
  black: number
  /** Moves most played first. */
  moves: ExplorerMove[]
}

/** Only the first plies of each game go into the explorer. */
export const EXPLORER_MAX_PLIES = 30

/** Moves listed per position at most. */
export const EXPLORER_MAX_MOVES = 20

/**
 * The part of a FEN that says which position it is: pieces, side to move,
 * castling and en passant. Move counters are left out, so the same position
 * reached by different move orders has the same key. chess.js only writes the
 * en passant square when the capture is possible, so it is safe to keep.
 */
export function positionKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

/** Total games of a move or position. */
export function explorerTotal(row: { white: number; draws: number; black: number }): number {
  return row.white + row.draws + row.black
}
