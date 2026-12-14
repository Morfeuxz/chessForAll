/**
 * Move quality and accuracy, shared by the analysis board (/analisar), the
 * coach (/treinador) and the end-of-game report. Everything here works from
 * engine evaluations; the board reasons (sacrifice, hanging piece...) live in
 * coachMotifs.ts.
 */

export type Side = 'white' | 'black'

/**
 * Engine evaluation of a position, always from White's point of view.
 * Exactly one of the fields is set:
 * - cp: centipawns (100 = one pawn); positive is good for White
 * - mate: moves until mate; positive means White mates, negative means Black mates
 */
export type Evaluation = { cp: number; mate?: undefined } | { mate: number; cp?: undefined }

/** From the best to the worst. "brilliant" is a best move that gives up material on purpose. */
export const MOVE_QUALITIES = ['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const
export type MoveQuality = (typeof MOVE_QUALITIES)[number]

/** Centipawn loss limits of each quality (inclusive); above the last one is a blunder. */
export const QUALITY_LIMITS = { best: 10, good: 50, inaccuracy: 100, mistake: 300 } as const

/** Evaluations beyond this many centipawns count the same: a won game stays won. */
const SCORE_CAP = 1_000

/** The evaluation in centipawns from the mover's side, mates turned into big numbers, capped. */
export function moverScore(evaluation: Evaluation, mover: Side): number {
  const sign = mover === 'white' ? 1 : -1
  const raw =
    evaluation.mate !== undefined
      ? Math.sign(evaluation.mate) * (10_000 - 10 * Math.abs(evaluation.mate))
      : evaluation.cp
  return Math.min(SCORE_CAP, Math.max(-SCORE_CAP, sign * raw))
}

/** How much the move cost the mover, in centipawns (never negative). */
export function centipawnLoss(before: Evaluation, after: Evaluation, mover: Side): number {
  return Math.max(0, moverScore(before, mover) - moverScore(after, mover))
}

/**
 * Chance of winning for `side`, from 0 to 100, on a logistic curve: about 60
 * with one pawn more, 77 with three, 100 with a forced mate.
 */
export function winChance(evaluation: Evaluation, side: Side): number {
  if (evaluation.mate !== undefined) {
    const whiteMates = evaluation.mate > 0
    return whiteMates === (side === 'white') ? 100 : 0
  }
  const cp = side === 'white' ? evaluation.cp : -evaluation.cp
  return 100 / (1 + Math.exp(-0.004 * cp))
}

/**
 * Accuracy of one move, from 0 to 100: 100 when the mover's winning chance did
 * not drop, falling quickly as it drops (about 66 for a 10-point drop, 17 for 40, 0 for 100).
 */
export function moveAccuracy(before: Evaluation, after: Evaluation, mover: Side): number {
  const drop = Math.max(0, winChance(before, mover) - winChance(after, mover))
  return Math.max(0, Math.min(100, 103 * Math.exp(-0.04 * drop) - 3))
}

export interface ClassifyOptions {
  /** The move is the engine's first choice: never worse than "best". */
  engineBest?: boolean
  /** The move gives up material on purpose (from coachMotifs). Needed for "brilliant". */
  sacrifice?: boolean
}

/**
 * Quality of a move from the evaluations before and after it.
 * A sacrifice is "brilliant" when it costs nothing, the mover was not already
 * winning easily and is not worse afterwards.
 */
export function classifyMove(
  before: Evaluation,
  after: Evaluation,
  mover: Side,
  options: ClassifyOptions = {},
): MoveQuality {
  const loss = centipawnLoss(before, after, mover)
  const sound = options.engineBest === true || loss <= QUALITY_LIMITS.best
  if (sound && options.sacrifice === true && winChance(before, mover) < 90 && winChance(after, mover) >= 45) {
    return 'brilliant'
  }
  if (sound) return 'best'
  if (loss <= QUALITY_LIMITS.good) return 'good'
  if (loss <= QUALITY_LIMITS.inaccuracy) return 'inaccuracy'
  if (loss <= QUALITY_LIMITS.mistake) return 'mistake'
  return 'blunder'
}

/** One judged move of a game. */
export interface JudgedMove {
  mover: Side
  quality: MoveQuality
  /** 0 to 100, from moveAccuracy. */
  accuracy: number
}

export interface SideSummary {
  /** Average accuracy of the side's moves, 0 to 100 with one decimal; null with no moves. */
  accuracy: number | null
  counts: Record<MoveQuality, number>
}

const emptyCounts = (): Record<MoveQuality, number> => ({
  brilliant: 0,
  best: 0,
  good: 0,
  inaccuracy: 0,
  mistake: 0,
  blunder: 0,
})

/** Accuracy and how many moves of each quality, for each side. */
export function summarizeGame(moves: readonly JudgedMove[]): Record<Side, SideSummary> {
  const summary = (side: Side): SideSummary => {
    const own = moves.filter((move) => move.mover === side)
    const counts = emptyCounts()
    for (const move of own) counts[move.quality]++
    const total = own.reduce((sum, move) => sum + move.accuracy, 0)
    return { accuracy: own.length === 0 ? null : Math.round((total / own.length) * 10) / 10, counts }
  }
  return { white: summary('white'), black: summary('black') }
}
