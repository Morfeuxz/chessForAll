import { Chess, type Move, type Square } from 'chess.js'
import { useCallback, useMemo, useState } from 'react'
import { getOutcome, sideToMove } from './outcome'

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

export interface MoveRequest {
  from: Square
  to: Square
  promotion?: PromotionPiece
}

/**
 * Two players on the same device. State is the list of moves played;
 * the position is rebuilt from it, so undo is just dropping the last move.
 */
export function useLocalGame() {
  const [moves, setMoves] = useState<MoveRequest[]>([])

  const chess = useMemo(() => {
    const game = new Chess()
    for (const move of moves) game.move(move)
    return game
  }, [moves])

  const history: Move[] = useMemo(() => chess.history({ verbose: true }), [chess])
  const outcome = useMemo(() => getOutcome(chess), [chess])

  /** Plays a move if it is legal. Returns whether it was played. */
  const play = useCallback(
    (request: MoveRequest): boolean => {
      if (outcome) return false
      const legal = chess.moves({ square: request.from, verbose: true }).some((m) => m.to === request.to)
      if (!legal) return false
      setMoves((current) => [...current, request])
      return true
    },
    [chess, outcome],
  )

  /** Whether moving from → to is a pawn reaching the last rank (needs a promotion piece). */
  const needsPromotion = useCallback(
    (from: Square, to: Square) =>
      chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined),
    [chess],
  )

  const legalTargets = useCallback(
    (from: Square): Square[] => chess.moves({ square: from, verbose: true }).map((m) => m.to),
    [chess],
  )

  /** Takes back the last `count` moves (2 in games against the computer). */
  const undo = useCallback(
    (count = 1) => setMoves((current) => current.slice(0, Math.max(0, current.length - count))),
    [],
  )
  const reset = useCallback(() => setMoves([]), [])

  return {
    fen: chess.fen(),
    turn: sideToMove(chess),
    inCheck: chess.inCheck(),
    history,
    outcome,
    pgn: chess.pgn(),
    play,
    needsPromotion,
    legalTargets,
    pieceAt: (square: Square) => chess.get(square),
    undo,
    reset,
  }
}
