import {
  type CoachLine,
  type Evaluation,
  type MoveQuality,
  type Side,
  classifyMove,
  coachComment,
  coachHint,
  coachMotifs,
  moveAccuracy,
  pieceName,
  sanOf,
} from '@chessforall/shared'
import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type AnalysisLimits, type PositionAnalysis, StockfishEngine } from '../engine/stockfish'

/** Quick enough to keep up with a game, deep enough to spot tactics. */
export const COACH_LIMITS: AnalysisLimits = { depth: 12, movetimeMs: 500 }

export interface CoachedMove {
  /** Index in the game's history. */
  ply: number
  mover: Side
  san: string
  quality: MoveQuality
  accuracy: number
  /** Engine's best move in SAN, when the move played was not it. */
  best: string | null
  /** The same best move in UCI, for an arrow on the board. */
  bestUci: string | null
  lines: CoachLine[]
}

interface PlayedMove {
  before: string
  after: string
  lan: string
  san: string
}

/** Evaluation of a finished position, where the engine has nothing to search. */
function terminalAnalysis(fen: string): PositionAnalysis | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) {
    return { evaluation: { mate: chess.turn() === 'b' ? 1 : -1 }, bestMove: null, pv: [], depth: 0 }
  }
  if (chess.isGameOver()) return { evaluation: { cp: 0 }, bestMove: null, pv: [], depth: 0 }
  return null
}

/** Judges one move from the analyses before and after it. */
export function judgeMove(
  move: PlayedMove,
  ply: number,
  mover: Side,
  before: PositionAnalysis,
  after: PositionAnalysis,
): CoachedMove {
  const engineBest = before.bestMove === move.lan
  const motifs = coachMotifs({
    fen: move.before,
    move: move.lan,
    before: before.evaluation,
    after: after.evaluation,
    bestMove: before.bestMove,
  })
  const sacrifice = motifs.some((m) => m.kind === 'sacrifice')
  const quality = classifyMove(before.evaluation, after.evaluation, mover, { engineBest, sacrifice })
  const best = !engineBest && before.bestMove ? sanOf(move.before, before.bestMove) : null
  return {
    ply,
    mover,
    san: move.san,
    quality,
    accuracy: engineBest ? 100 : moveAccuracy(before.evaluation, after.evaluation, mover),
    best,
    bestUci: best ? before.bestMove : null,
    lines: coachComment({ quality, motifs, best }),
  }
}

/**
 * Watches a game and judges the player's moves with Stockfish, in its own
 * worker (the bot has another one). Positions are analysed once and kept by
 * FEN, so undoing and replaying costs nothing.
 */
export function useCoach(history: readonly PlayedMove[], playerSide: Side, enabled: boolean) {
  const engineRef = useRef<StockfishEngine | null>(null)
  const pending = useRef(new Set<string>())
  const [analyses, setAnalyses] = useState<ReadonlyMap<string, PositionAnalysis>>(() => new Map())

  useEffect(() => {
    const waiting = pending.current
    return () => {
      // Searches of a stopped engine never answer: forget them so they are asked again.
      engineRef.current?.terminate()
      engineRef.current = null
      waiting.clear()
    }
  }, [])

  const playerColor = playerSide === 'white' ? 'w' : 'b'
  const startFen = history[0]?.before ?? new Chess().fen()
  const currentFen = history.at(-1)?.after ?? startFen
  const playerToMove = new Chess(currentFen).turn() === playerColor

  // Positions needed: around each player move, and the current one when it is the player's turn.
  const needed = useMemo(() => {
    const fens = new Set<string>()
    for (const move of history) {
      if (new Chess(move.before).turn() !== playerColor) continue
      fens.add(move.before)
      fens.add(move.after)
    }
    if (playerToMove) fens.add(currentFen)
    return [...fens]
  }, [currentFen, history, playerColor, playerToMove])

  const lookup = useCallback(
    (fen: string): PositionAnalysis | null => analyses.get(fen) ?? terminalAnalysis(fen),
    [analyses],
  )

  useEffect(() => {
    if (!enabled) return
    for (const fen of needed) {
      if (analyses.has(fen) || pending.current.has(fen) || terminalAnalysis(fen)) continue
      pending.current.add(fen)
      const engine = (engineRef.current ??= new StockfishEngine())
      void engine
        .analyze(fen, COACH_LIMITS)
        .catch(() => null)
        .then((result) => {
          pending.current.delete(fen)
          if (result) setAnalyses((current) => new Map(current).set(fen, result))
        })
    }
  }, [analyses, enabled, needed])

  const moves = useMemo(
    () =>
      history.map((move, ply): CoachedMove | null => {
        const mover: Side = new Chess(move.before).turn() === 'w' ? 'white' : 'black'
        if (mover !== playerSide) return null
        const before = lookup(move.before)
        const after = lookup(move.after)
        return before && after ? judgeMove(move, ply, mover, before, after) : null
      }),
    [history, lookup, playerSide],
  )

  /** The hint for the current position, or null while it is not ready (or not the player's turn). */
  const hint = useMemo(() => {
    if (!playerToMove) return null
    const analysis = lookup(currentFen)
    if (!analysis?.bestMove) return null
    const piece = new Chess(currentFen).get(analysis.bestMove.slice(0, 2) as Square)
    if (!piece) return null
    const motifs = coachMotifs({ fen: currentFen, move: analysis.bestMove })
    return {
      from: analysis.bestMove.slice(0, 2),
      lines: coachHint({ motifs, piece: pieceName(piece.type) }),
    }
  }, [currentFen, lookup, playerToMove])

  /** Evaluation of a position of the game, or null while it is not analysed. */
  const evaluationOf = useCallback((fen: string): Evaluation | null => lookup(fen)?.evaluation ?? null, [lookup])

  const thinking = enabled && needed.some((fen) => !lookup(fen))
  return { moves, hint, thinking, evaluationOf }
}
