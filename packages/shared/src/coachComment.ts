import type { Motif, PieceName } from './coachMotifs.ts'
import type { MoveQuality } from './moveQuality.ts'

/**
 * What the coach says about a move (task C4.3). The shared code only chooses
 * the topics and the variables; the sentences themselves live in the web app's
 * translations, under "coach.lines", as lists of variants:
 *
 *   coach.lines.quality.<quality>   opening sentence, by move quality
 *   coach.lines.reason.<reason>     why, from the board motifs
 *   coach.lines.better              "the best move was {{best}}"
 *   coach.lines.hint.<hint>         a hint before the player moves
 *
 * Variables: {{piece}} and {{square}} (the piece is a key of coach.pieces),
 * {{best}} (a move in SAN), {{moves}} (moves to mate), {{targets}} (pieces
 * under a fork, already joined by the app). See docs/treinador.md.
 */

export const COACH_REASONS = [
  'checkmate',
  'mateFound',
  'mateMissed',
  'mateAllowed',
  'pieceLost',
  'hangingPiece',
  'missedCapture',
  'sacrifice',
  'fork',
  'pin',
  'promotion',
  'castle',
  'check',
  'capture',
] as const
export type CoachReason = (typeof COACH_REASONS)[number]

export const COACH_HINTS = ['mate', 'capture', 'check', 'piece', 'calm'] as const
export type CoachHint = (typeof COACH_HINTS)[number]

export interface CoachVars {
  piece?: PieceName
  square?: string
  best?: string
  moves?: number
  targets?: PieceName[]
}

/** One sentence: a topic key under coach.lines and its variables. */
export interface CoachLine {
  key: string
  vars: CoachVars
}

const BAD: readonly MoveQuality[] = ['inaccuracy', 'mistake', 'blunder']

/** Reasons worth saying after a weak move, most important first. */
const BAD_REASONS: readonly CoachReason[] = ['mateAllowed', 'mateMissed', 'pieceLost', 'hangingPiece', 'missedCapture']
/** Reasons worth saying after a good move, most important first. */
const GOOD_REASONS: readonly CoachReason[] = [
  'mateFound',
  'sacrifice',
  'fork',
  'pin',
  'promotion',
  'castle',
  'check',
  'capture',
]

/** The motif behind each reason; "pieceLost" is a sacrifice that did not work. */
function reasonsOf(motifs: readonly Motif[]): Map<CoachReason, CoachVars> {
  const reasons = new Map<CoachReason, CoachVars>()
  for (const motif of motifs) {
    switch (motif.kind) {
      case 'checkmate':
        reasons.set('checkmate', {})
        break
      case 'mateFound':
      case 'mateMissed':
      case 'mateAllowed':
        reasons.set(motif.kind, { moves: motif.moves })
        break
      case 'sacrifice':
        reasons.set('sacrifice', { piece: motif.piece, square: motif.square })
        reasons.set('pieceLost', { piece: motif.piece, square: motif.square })
        break
      case 'hangingPiece':
      case 'missedCapture':
      case 'capture':
        reasons.set(motif.kind, { piece: motif.piece, square: motif.square })
        break
      case 'fork':
        reasons.set('fork', { piece: motif.piece, square: motif.square, targets: motif.targets.map((t) => t.piece) })
        break
      case 'pin':
        reasons.set('pin', { piece: motif.pinned.piece, square: motif.pinned.square })
        break
      case 'promotion':
        reasons.set('promotion', { piece: motif.piece })
        break
      case 'castle':
      case 'check':
        reasons.set(motif.kind, {})
        break
    }
  }
  return reasons
}

export interface CommentInput {
  quality: MoveQuality
  motifs: readonly Motif[]
  /** The engine's best move in SAN, when it differs from the move played. */
  best?: string | null
}

/**
 * The coach's comment on the player's move: an opening sentence by quality,
 * then the main reason when there is one, then the better move after a weak
 * move. Checkmate is said on its own.
 */
export function coachComment({ quality, motifs, best }: CommentInput): CoachLine[] {
  const reasons = reasonsOf(motifs)
  if (reasons.has('checkmate')) return [{ key: 'reason.checkmate', vars: {} }]

  const bad = BAD.includes(quality)
  const order = bad ? BAD_REASONS : GOOD_REASONS
  // A sacrifice is only praised when the move was really good.
  const allowed = order.filter((r) => r !== 'sacrifice' || quality === 'brilliant')
  const reason = allowed.find((r) => reasons.has(r))

  const lines: CoachLine[] = [{ key: `quality.${quality}`, vars: {} }]
  if (reason) lines.push({ key: `reason.${reason}`, vars: reasons.get(reason)! })
  if (bad && best) lines.push({ key: 'better', vars: { best } })
  return lines
}

export interface HintInput {
  /** Motifs of the engine's best move in the current position. */
  motifs: readonly Motif[]
  /** The piece the best move moves. */
  piece: PieceName
}

/** A hint before the player moves, without giving the move away: what to look for, then which piece. */
export function coachHint({ motifs, piece }: HintInput): CoachLine[] {
  const kinds = new Set(motifs.map((m) => m.kind))
  const theme: CoachHint | null =
    kinds.has('checkmate') || kinds.has('mateFound')
      ? 'mate'
      : kinds.has('capture') || kinds.has('fork')
        ? 'capture'
        : kinds.has('check')
          ? 'check'
          : null
  const lines: CoachLine[] = [{ key: `hint.${theme ?? 'calm'}`, vars: {} }]
  lines.push({ key: 'hint.piece', vars: { piece } })
  return lines
}

/**
 * Which variant of a sentence to use: varies from move to move but stays the
 * same when the screen draws again. `seed` is usually the ply.
 */
export function pickVariant(count: number, seed: number): number {
  if (count <= 0) return 0
  // A small integer hash so neighbouring plies do not walk the list in order.
  const mixed = Math.imul(seed + 1, 2_654_435_761) >>> 0
  return mixed % count
}
