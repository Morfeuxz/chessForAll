import { Chess } from 'chess.js'
import { classifyMove } from '@chessforall/shared'
import type { Evaluation, MoveClassification } from './types'

export interface AnalyzedPosition {
  fen: string
  /** Move that led here (none for the starting position). */
  move: { uci: string; san: string; from: string; to: string; mover: 'white' | 'black' } | null
  /** Set when the game is over in this position: no engine search is needed. */
  terminal: { evaluation: Evaluation; result: '1-0' | '0-1' | '1/2-1/2' } | null
}

/** Every position of the game, from the start to after the last move. */
export function positionsOf(initialFen: string, moves: readonly string[]): AnalyzedPosition[] {
  const chess = new Chess(initialFen)
  const positions: AnalyzedPosition[] = [{ fen: chess.fen(), move: null, terminal: terminalOf(chess) }]
  for (const uci of moves) {
    const mover = chess.turn() === 'w' ? 'white' : 'black'
    const played = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
    positions.push({
      fen: chess.fen(),
      move: { uci, san: played.san, from: played.from, to: played.to, mover },
      terminal: terminalOf(chess),
    })
  }
  return positions
}

function terminalOf(chess: Chess): AnalyzedPosition['terminal'] {
  if (chess.isCheckmate()) {
    // The side to move is mated: a "mate" for the other side, stronger than any mate in N.
    const whiteWon = chess.turn() === 'b'
    return { evaluation: { mate: whiteWon ? 1 : -1 }, result: whiteWon ? '1-0' : '0-1' }
  }
  if (chess.isDraw() || chess.isStalemate()) return { evaluation: { cp: 0 }, result: '1/2-1/2' }
  return null
}

/**
 * Quality of the move that led to position `index`, from the evaluations before
 * and after it. The engine's own best move always counts as "best".
 */
export function classifyAt(
  positions: readonly AnalyzedPosition[],
  evaluations: readonly (Evaluation | null)[],
  bestMoves: readonly (string | null)[],
  index: number,
): MoveClassification | null {
  const move = positions[index]?.move
  const before = evaluations[index - 1]
  const after = evaluations[index]
  if (!move || !before || !after) return null
  return classifyMove(before, after, move.mover, { engineBest: bestMoves[index - 1] === move.uci })
}

export type MistakeCounts = Record<'inaccuracy' | 'mistake' | 'blunder', number>

/** Inaccuracies, mistakes and blunders of each side. */
export function countMistakes(
  positions: readonly AnalyzedPosition[],
  classifications: readonly (MoveClassification | null)[],
): Record<'white' | 'black', MistakeCounts> {
  const counts = {
    white: { inaccuracy: 0, mistake: 0, blunder: 0 },
    black: { inaccuracy: 0, mistake: 0, blunder: 0 },
  }
  classifications.forEach((c, index) => {
    const mover = positions[index]?.move?.mover
    if (mover && (c === 'inaccuracy' || c === 'mistake' || c === 'blunder')) counts[mover][c]++
  })
  return counts
}

/**
 * Share of the evaluation bar for White, from 0 to 1. A logistic curve keeps
 * small advantages visible and big ones from filling the bar.
 */
export function whiteShare(evaluation: Evaluation): number {
  if (evaluation.mate !== undefined) return evaluation.mate > 0 ? 1 : 0
  return 1 / (1 + Math.exp(-0.004 * evaluation.cp))
}

/** "+1.3", "-0.4", "M3", "-M2". */
export function formatEvaluation(evaluation: Evaluation): string {
  if (evaluation.mate !== undefined) return `${evaluation.mate < 0 ? '-' : ''}M${Math.abs(evaluation.mate)}`
  const pawns = evaluation.cp / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
}
