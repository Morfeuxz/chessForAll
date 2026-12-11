/**
 * Engine evaluation of a position, always from White's point of view.
 * Exactly one of the fields is set:
 * - cp: centipawns (100 = one pawn); positive is good for White
 * - mate: moves until mate; positive means White mates, negative means Black mates
 */
export type Evaluation = { cp: number; mate?: undefined } | { mate: number; cp?: undefined }

/** Quality of a move, judged by how much the mover's evaluation dropped. */
export type MoveClassification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

/**
 * Signature of the classifier written in task G1.3 (classify.ts):
 *   classifyMove(before, after, mover) => MoveClassification
 * `before` is the evaluation before the move, `after` the evaluation after it.
 */
export type ClassifyMove = (before: Evaluation, after: Evaluation, mover: 'white' | 'black') => MoveClassification
