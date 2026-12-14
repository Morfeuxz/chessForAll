import {
  type Evaluation,
  type MoveQuality,
  type Side,
  type SideSummary,
  classifyMove,
  coachMotifs,
  moveAccuracy,
  sanOf,
  summarizeGame,
  winChance,
} from '@chessforall/shared'
import type { AnalyzedPosition } from '../analysis/game'

export interface ReportMove {
  /** Index of the position the move leads to (1 is the first move). */
  index: number
  mover: Side
  san: string
  quality: MoveQuality
  accuracy: number
  /** How much the mover's winning chance dropped, 0 to 100. */
  drop: number
  /** The engine's best move in SAN when another move was played. */
  best: string | null
}

export interface GameReport {
  /** By position index; null for the start and for moves not analysed yet. */
  moves: (ReportMove | null)[]
  summary: Record<Side, SideSummary>
  /** The moves that changed the game most (mistakes and blunders, biggest drop first, at most 3). */
  moments: ReportMove[]
  /** White's winning chance after each position (0 to 100), null where not analysed. */
  curve: (number | null)[]
}

/** The end-of-game report, from the analysis of every position (task C4.5). */
export function buildReport(
  positions: readonly AnalyzedPosition[],
  evaluations: readonly (Evaluation | null)[],
  bestMoves: readonly (string | null)[],
): GameReport {
  const moves = positions.map((position, index): ReportMove | null => {
    const move = position.move
    const before = evaluations[index - 1]
    const after = evaluations[index]
    if (!move || !before || !after) return null
    const fenBefore = positions[index - 1]!.fen
    const bestMove = bestMoves[index - 1] ?? null
    const engineBest = bestMove === move.uci
    const sacrifice = coachMotifs({ fen: fenBefore, move: move.uci }).some((m) => m.kind === 'sacrifice')
    return {
      index,
      mover: move.mover,
      san: move.san,
      quality: classifyMove(before, after, move.mover, { engineBest, sacrifice }),
      accuracy: engineBest ? 100 : moveAccuracy(before, after, move.mover),
      drop: Math.max(0, winChance(before, move.mover) - winChance(after, move.mover)),
      best: !engineBest && bestMove ? sanOf(fenBefore, bestMove) : null,
    }
  })
  const judged = moves.filter((m): m is ReportMove => m !== null)
  const moments = judged
    .filter((m) => m.quality === 'mistake' || m.quality === 'blunder')
    .sort((a, b) => b.drop - a.drop || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
  return {
    moves,
    summary: summarizeGame(judged),
    moments,
    curve: evaluations.map((e) => (e ? winChance(e, 'white') : null)),
  }
}
