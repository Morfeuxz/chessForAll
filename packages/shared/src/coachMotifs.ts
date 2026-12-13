import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { Evaluation, Side } from './moveQuality.ts'

/**
 * Board reasons behind a move, for the coach's comments (task C4.2): what the
 * move did (check, capture, fork, pin, sacrifice) and what it left behind
 * (a piece without defence, a mate missed or allowed). Plain board checks, no
 * engine search: good enough to explain a move, not to judge it.
 */

export type PieceName = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'

export interface PlacedPiece {
  piece: PieceName
  square: Square
}

export type Motif =
  /** The move mates. */
  | { kind: 'checkmate' }
  | { kind: 'check' }
  | ({ kind: 'capture' } & PlacedPiece)
  | { kind: 'promotion'; piece: PieceName }
  | { kind: 'castle'; side: 'kingside' | 'queenside' }
  /** The moved piece now attacks two or more targets worth attacking. */
  | ({ kind: 'fork'; targets: PlacedPiece[] } & PlacedPiece)
  /** The moved piece pins `pinned` to `behind` (the king or a more valuable piece). */
  | ({ kind: 'pin'; pinned: PlacedPiece; behind: PlacedPiece } & PlacedPiece)
  /** The moved piece can be taken and the trade loses material: on purpose or not, the quality says. */
  | ({ kind: 'sacrifice' } & PlacedPiece)
  /** Another of the mover's pieces can now be taken for free or by a cheaper piece. */
  | ({ kind: 'hangingPiece' } & PlacedPiece)
  /** Material the opponent left without defence and the move did not take. */
  | ({ kind: 'missedCapture' } & PlacedPiece)
  /** The mover now has a forced mate (it did not before). */
  | { kind: 'mateFound'; moves: number }
  /** The mover had a forced mate and the move lost it. */
  | { kind: 'mateMissed'; moves: number }
  /** The opponent now has a forced mate. */
  | { kind: 'mateAllowed'; moves: number }

export type MotifKind = Motif['kind']

export interface MoveFacts {
  /** Position before the move. */
  fen: string
  /** The move played, in UCI ("e2e4", "e7e8q"). */
  move: string
  /** Evaluations before and after the move (White's point of view), when known. */
  before?: Evaluation | null
  after?: Evaluation | null
  /** The engine's best move in the position before, in UCI, when known. */
  bestMove?: string | null
}

export const PIECE_VALUES: Record<PieceName, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 }

const NAMES: Record<PieceSymbol, PieceName> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function pieceName(symbol: PieceSymbol): PieceName {
  return NAMES[symbol]
}

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const sideOf = (color: Color): Side => (color === 'w' ? 'white' : 'black')

function playUci(chess: Chess, uci: string) {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
  } catch {
    return null
  }
}

/** Every piece of `color` on the board, with its square. */
function piecesOf(chess: Chess, color: Color): (PlacedPiece & { value: number })[] {
  const found: (PlacedPiece & { value: number })[] = []
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color) {
        const piece = pieceName(cell.type)
        found.push({ piece, square: cell.square, value: PIECE_VALUES[piece] })
      }
    }
  }
  return found
}

/**
 * True when the piece of `color` on `square` can be taken with profit: it is
 * attacked and either has no defender or its cheapest attacker is worth less.
 */
function isLoose(chess: Chess, square: Square, color: Color): boolean {
  const target = chess.get(square)
  if (!target || target.type === 'k') return false
  const attackers = chess.attackers(square, other(color))
  if (attackers.length === 0) return false
  if (chess.attackers(square, color).length === 0) return true
  const cheapest = Math.min(...attackers.map((s) => PIECE_VALUES[pieceName(chess.get(s)!.type)] || 100))
  return cheapest < PIECE_VALUES[pieceName(target.type)]
}

/** Opponent pieces attacked by the piece on `from` that are worth attacking: the king, undefended or more valuable pieces. */
function forkTargets(chess: Chess, from: Square, color: Color): PlacedPiece[] {
  const attacker = chess.get(from)
  if (!attacker) return []
  const ownValue = PIECE_VALUES[pieceName(attacker.type)]
  return piecesOf(chess, other(color)).filter(
    (target) =>
      chess.attackers(target.square, color).includes(from) &&
      (target.piece === 'king' || target.value > ownValue || chess.attackers(target.square, other(color)).length === 0) &&
      target.value + (target.piece === 'king' ? 100 : 0) >= 3,
  )
}

const LINES: Record<'b' | 'r', [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
}

function squareAt(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null
  return `${'abcdefgh'[file]}${rank + 1}` as Square
}

/** A pin made by the line piece on `from`: an enemy piece with the king or a more valuable piece behind it. */
function pinBy(chess: Chess, from: Square): { pinned: PlacedPiece; behind: PlacedPiece } | null {
  const slider = chess.get(from)
  if (!slider || !['b', 'r', 'q'].includes(slider.type)) return null
  const directions = slider.type === 'q' ? [...LINES.b, ...LINES.r] : LINES[slider.type as 'b' | 'r']
  for (const [df, dr] of directions) {
    let file = from.charCodeAt(0) - 97 + df
    let rank = Number(from[1]) - 1 + dr
    const seen: PlacedPiece[] = []
    for (let square = squareAt(file, rank); square && seen.length < 2; square = squareAt(file, rank)) {
      const cell = chess.get(square)
      if (cell) {
        if (cell.color === slider.color) break
        seen.push({ piece: pieceName(cell.type), square })
      }
      file += df
      rank += dr
    }
    const [pinned, behind] = seen
    if (pinned && behind && pinned.piece !== 'king') {
      const worthIt = behind.piece === 'king' || PIECE_VALUES[behind.piece] > PIECE_VALUES[pinned.piece]
      if (worthIt) return { pinned, behind }
    }
  }
  return null
}

/** Moves to mate for `side`, or null when the evaluation is not a forced mate for it. */
function mateFor(evaluation: Evaluation | null | undefined, side: Side): number | null {
  if (!evaluation || evaluation.mate === undefined) return null
  const whiteMates = evaluation.mate > 0
  return whiteMates === (side === 'white') ? Math.abs(evaluation.mate) : null
}

/**
 * The reasons behind a move, most important first. Returns an empty list for
 * an illegal move.
 */
export function coachMotifs(facts: MoveFacts): Motif[] {
  const chess = new Chess(facts.fen)
  const color = chess.turn()
  const mover = sideOf(color)
  const looseBefore = piecesOf(chess, other(color)).filter((p) => isLoose(chess, p.square, other(color)))
  const played = playUci(chess, facts.move)
  if (!played) return []

  const motifs: Motif[] = []
  if (chess.isCheckmate()) return [{ kind: 'checkmate' }]

  // What the evaluations say about mates.
  const mateBefore = mateFor(facts.before, mover)
  const mateAfter = mateFor(facts.after, mover)
  const theirMate = mateFor(facts.after, mover === 'white' ? 'black' : 'white')
  const theirMateBefore = mateFor(facts.before, mover === 'white' ? 'black' : 'white')
  if (theirMate !== null && theirMateBefore === null) motifs.push({ kind: 'mateAllowed', moves: theirMate })
  if (mateBefore !== null && mateAfter === null) motifs.push({ kind: 'mateMissed', moves: mateBefore })
  if (mateAfter !== null && mateBefore === null) motifs.push({ kind: 'mateFound', moves: mateAfter })

  // The moved piece: given away, or a fork or a pin.
  const moved = { piece: pieceName(played.promotion ?? played.piece), square: played.to }
  const capturedValue = played.captured ? PIECE_VALUES[pieceName(played.captured)] : 0
  const movedLoose = isLoose(chess, played.to, color) && PIECE_VALUES[moved.piece] > capturedValue + 1
  if (movedLoose) motifs.push({ kind: 'sacrifice', ...moved })

  // Another piece left without defence (the most valuable one).
  const hanging = piecesOf(chess, color)
    .filter((p) => p.square !== played.to && isLoose(chess, p.square, color))
    .sort((a, b) => b.value - a.value)[0]
  if (hanging) motifs.push({ kind: 'hangingPiece', piece: hanging.piece, square: hanging.square })

  if (!movedLoose) {
    const targets = forkTargets(chess, played.to, color)
    if (targets.length >= 2) motifs.push({ kind: 'fork', ...moved, targets })
    const pin = pinBy(chess, played.to)
    if (pin) motifs.push({ kind: 'pin', ...moved, ...pin })
  }

  if (chess.inCheck()) motifs.push({ kind: 'check' })
  if (played.captured) motifs.push({ kind: 'capture', piece: pieceName(played.captured), square: played.to })
  if (played.promotion) motifs.push({ kind: 'promotion', piece: pieceName(played.promotion) })
  if (played.isKingsideCastle()) motifs.push({ kind: 'castle', side: 'kingside' })
  if (played.isQueensideCastle()) motifs.push({ kind: 'castle', side: 'queenside' })

  // A free piece the opponent had left and the engine would have taken.
  if (facts.bestMove && facts.bestMove !== facts.move && !played.captured) {
    const target = facts.bestMove.slice(2, 4) as Square
    const free = looseBefore.find((p) => p.square === target)
    if (free && free.value >= 3) motifs.push({ kind: 'missedCapture', piece: free.piece, square: free.square })
  }
  return motifs
}

/** The move in SAN ("Nf3") in the position `fen`, or null when it is not legal there. */
export function sanOf(fen: string, uci: string): string | null {
  return playUci(new Chess(fen), uci)?.san ?? null
}
