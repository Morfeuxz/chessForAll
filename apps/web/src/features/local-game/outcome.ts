import type { Chess } from 'chess.js'

export type Side = 'white' | 'black'

/** How a game ended, or null while it goes on. */
export type Outcome =
  | { kind: 'checkmate'; winner: Side }
  | { kind: 'stalemate' | 'insufficientMaterial' | 'threefoldRepetition' | 'fiftyMoves'; winner: null }
  | null

/** Reads the outcome of the current position. Draw checks follow the order a player would notice them. */
export function getOutcome(chess: Chess): Outcome {
  if (chess.isCheckmate()) {
    // The side to move is the one that got mated.
    return { kind: 'checkmate', winner: chess.turn() === 'w' ? 'black' : 'white' }
  }
  if (chess.isStalemate()) return { kind: 'stalemate', winner: null }
  if (chess.isInsufficientMaterial()) return { kind: 'insufficientMaterial', winner: null }
  if (chess.isThreefoldRepetition()) return { kind: 'threefoldRepetition', winner: null }
  if (chess.isDrawByFiftyMoves()) return { kind: 'fiftyMoves', winner: null }
  return null
}

export function sideToMove(chess: Chess): Side {
  return chess.turn() === 'w' ? 'white' : 'black'
}
