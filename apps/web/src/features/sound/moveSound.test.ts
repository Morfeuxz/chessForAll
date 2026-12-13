import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { moveSoundFor } from './moveSound'

/** Plays `moves` from `fen` and answers the sound of the last one. */
function soundOf(moves: string[], fen?: string) {
  const chess = new Chess(fen)
  let prev = chess.fen()
  let last = { from: '', to: '' }
  for (const san of moves) {
    prev = chess.fen()
    const m = chess.move(san)
    last = { from: m.from, to: m.to }
  }
  return moveSoundFor(prev, chess.fen(), last)
}

describe('moveSoundFor', () => {
  it('plays a quiet move', () => {
    expect(soundOf(['e4'])).toBe('move')
  })

  it('plays a capture, en passant too', () => {
    expect(soundOf(['e4', 'd5', 'exd5'])).toBe('capture')
    expect(soundOf(['e4', 'a6', 'e5', 'd5', 'exd6'])).toBe('capture')
  })

  it('plays castling on both sides', () => {
    expect(soundOf(['O-O'], 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')).toBe('castle')
    expect(soundOf(['O-O-O'], 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1')).toBe('castle')
  })

  it('plays a promotion, also to a knight', () => {
    expect(soundOf(['a8=Q'], '7k/P7/8/8/8/8/8/K7 w - - 0 1')).toBe('check')
    expect(soundOf(['a8=N'], '7k/P7/8/8/8/8/8/K7 w - - 0 1')).toBe('promote')
  })

  it('check wins over capture', () => {
    expect(soundOf(['Bxf7+'], 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 3')).toBe('check')
  })

  it('stays quiet when the position is not one move later', () => {
    const start = new Chess().fen()
    const after = new Chess()
    after.move('e4')
    after.move('e5')
    expect(moveSoundFor(start, after.fen(), { from: 'e7', to: 'e5' })).toBeNull()
    expect(moveSoundFor(after.fen(), start, { from: 'e2', to: 'e4' })).toBeNull()
    expect(moveSoundFor(start, start, { from: 'e2', to: 'e4' })).toBeNull()
    expect(moveSoundFor('not a fen', start, { from: 'e2', to: 'e4' })).toBeNull()
  })
})
