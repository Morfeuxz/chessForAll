import { describe, expect, it } from 'vitest'
import { coachMotifs, sanOf } from './coachMotifs.ts'

const kinds = (...args: Parameters<typeof coachMotifs>) => coachMotifs(...args).map((m) => m.kind)

describe('coachMotifs', () => {
  it('finds checkmate alone', () => {
    // Fool's mate.
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2'
    expect(coachMotifs({ fen, move: 'd8h4' })).toEqual([{ kind: 'checkmate' }])
  })

  it('finds a knight fork of king and rook', () => {
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1'
    const fork = coachMotifs({ fen, move: 'b5c7' }).find((m) => m.kind === 'fork')
    expect(fork).toMatchObject({ piece: 'knight', square: 'c7' })
    expect(fork && 'targets' in fork ? fork.targets.map((t) => t.piece).sort() : []).toEqual(['king', 'rook'])
    expect(kinds({ fen, move: 'b5c7' })).toContain('check')
  })

  it('finds a bishop pinning a knight to the queen', () => {
    const fen = 'rnbqk2r/pppp1ppp/5n2/4p3/4P3/2NP4/PPP2PPP/R1BQKBNR w KQkq - 0 1'
    const pin = coachMotifs({ fen, move: 'c1g5' }).find((m) => m.kind === 'pin')
    expect(pin).toMatchObject({ piece: 'bishop', pinned: { piece: 'knight', square: 'f6' }, behind: { piece: 'queen', square: 'd8' } })
  })

  it('calls a piece moved where it can be taken a sacrifice', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3'
    expect(kinds({ fen, move: 'c4f7' })).toEqual(['sacrifice', 'check', 'capture'])
  })

  it('does not call an even trade a sacrifice', () => {
    const fen = '4k3/8/4p3/3n4/8/2N5/8/4K3 w - - 0 1'
    expect(kinds({ fen, move: 'c3d5' })).not.toContain('sacrifice')
  })

  it('points out another piece left without defence', () => {
    const fen = '4k3/8/8/4b3/8/8/8/R3K3 w - - 0 1'
    expect(coachMotifs({ fen, move: 'e1e2' })).toContainEqual({ kind: 'hangingPiece', piece: 'rook', square: 'a1' })
  })

  it('reports a free piece the engine would have taken', () => {
    const fen = '4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1'
    expect(coachMotifs({ fen, move: 'e1e2', bestMove: 'd1d5' })).toContainEqual({
      kind: 'missedCapture',
      piece: 'knight',
      square: 'd5',
    })
  })

  it('reads found, missed and allowed mates from the evaluations', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'
    expect(kinds({ fen, move: 'a1a7', before: { cp: 900 }, after: { mate: 5 } })).toContain('mateFound')
    expect(kinds({ fen, move: 'a1a2', before: { mate: 9 }, after: { cp: 900 } })).toContain('mateMissed')
    expect(coachMotifs({ fen, move: 'a1a2', before: { cp: 0 }, after: { mate: -2 } })[0]).toEqual({ kind: 'mateAllowed', moves: 2 })
  })

  it('names castling and promotion', () => {
    expect(kinds({ fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1', move: 'e1g1' })).toContain('castle')
    expect(coachMotifs({ fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1', move: 'a7a8q' })).toContainEqual({ kind: 'promotion', piece: 'queen' })
  })

  it('returns nothing for an illegal move', () => {
    expect(coachMotifs({ fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', move: 'e1e3' })).toEqual([])
  })
})

describe('sanOf', () => {
  it('turns UCI into SAN', () => {
    expect(sanOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'g1f3')).toBe('Nf3')
    expect(sanOf('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e3')).toBeNull()
  })
})
