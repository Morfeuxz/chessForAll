import type { ClassifyMove, Evaluation, MoveClassification } from './types'

function toMoverPerspective(evaluation: Evaluation, mover: 'white' | 'black'): number {
  const sign = mover === 'white' ? 1 : -1

  if (typeof evaluation.mate === 'number') {
    const mateScore = 10_000 - 10 * Math.abs(evaluation.mate)
    return sign * Math.sign(evaluation.mate) * mateScore
  }

  return sign * evaluation.cp
}

function clampEvaluation(value: number): number {
  return Math.min(1_000, Math.max(-1_000, value))
}

export const classifyMove: ClassifyMove = (before, after, mover): MoveClassification => {
  const beforeScore = clampEvaluation(toMoverPerspective(before, mover))
  const afterScore = clampEvaluation(toMoverPerspective(after, mover))
  const loss = Math.max(0, beforeScore - afterScore)

  if (loss <= 10) return 'best'
  if (loss <= 50) return 'good'
  if (loss <= 100) return 'inaccuracy'
  if (loss <= 300) return 'mistake'
  return 'blunder'
}
