import { Chess } from 'chess.js'

/** Every sound the site can play. */
export type SoundKind = 'move' | 'capture' | 'castle' | 'promote' | 'check' | 'gameStart' | 'gameEnd' | 'lowTime'

const PROMOTIONS = ['q', 'r', 'b', 'n'] as const

/** Placement and side to move: enough to tell two positions apart for our purpose. */
const core = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

/**
 * The sound for going from `prevFen` to `nextFen` by `move`, or null when the
 * new position is not one move after the old one (undo, new game, a jump in
 * the analysis), so the board stays quiet then.
 */
export function moveSoundFor(prevFen: string, nextFen: string, move: { from: string; to: string }): SoundKind | null {
  if (prevFen === nextFen) return null
  let chess: Chess
  try {
    chess = new Chess(prevFen)
  } catch {
    return null
  }
  const target = core(nextFen)
  for (const promotion of [undefined, ...PROMOTIONS]) {
    let played
    try {
      played = chess.move({ from: move.from, to: move.to, ...(promotion ? { promotion } : {}) })
    } catch {
      continue // illegal with this promotion piece (or at all)
    }
    const matches = core(chess.fen()) === target
    if (matches) {
      if (chess.inCheck()) return 'check'
      if (played.isPromotion()) return 'promote'
      if (played.isKingsideCastle() || played.isQueensideCastle()) return 'castle'
      if (played.captured) return 'capture' // en passant included
      return 'move'
    }
    chess.undo()
  }
  return null
}
