import type { Evaluation, MoveQuality, Side } from '@chessforall/shared'

/** Engine evaluation, from White's point of view (see packages/shared/src/moveQuality.ts). */
export type { Evaluation }

/** Quality of a move, judged by how much the mover's evaluation dropped. */
export type MoveClassification = MoveQuality

/**
 * Signature of the classifier written in task G1.3 (classify.ts):
 *   classifyMove(before, after, mover) => MoveClassification
 * `before` is the evaluation before the move, `after` the evaluation after it.
 */
export type ClassifyMove = (before: Evaluation, after: Evaluation, mover: Side) => MoveClassification
