import { classifyMove as classifyShared } from '@chessforall/shared'
import type { ClassifyMove } from './types'

/** The /analisar classifier; the logic lives in packages/shared so the coach uses the same limits. */
export const classifyMove: ClassifyMove = (before, after, mover) => classifyShared(before, after, mover)
