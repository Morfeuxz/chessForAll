import type { MoveClassification } from './types'

/** Symbol and color of the moves worth pointing out. */
export const MARKS: Partial<Record<MoveClassification, { symbol: string; className: string }>> = {
  brilliant: { symbol: '!!', className: 'text-cyan-600 dark:text-cyan-400' },
  inaccuracy: { symbol: '?!', className: 'text-yellow-600 dark:text-yellow-400' },
  mistake: { symbol: '?', className: 'text-orange-600 dark:text-orange-400' },
  blunder: { symbol: '??', className: 'text-red-600 dark:text-red-400' },
}
