import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { getOutcome } from './outcome'

describe('castling', () => {
  it('allows kingside castling', () => {
    const chess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')

    expect(chess.move('O-O').san).toBe('O-O')
  })

  it('allows queenside castling', () => {
    const chess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')

    expect(chess.move('O-O-O').san).toBe('O-O-O')
  })

  it('does not allow castling while the king is in check', () => {
    const chess = new Chess('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1')

    expect(() => chess.move('O-O')).toThrow()
  })

  it('does not allow castling through an attacked square', () => {
    const chess = new Chess('4kr2/8/8/8/8/8/8/4K2R w K - 0 1')

    expect(() => chess.move('O-O')).toThrow()
  })

  it('does not allow castling after the king has moved and returned', () => {
    const chess = new Chess()
    for (const san of ['e4', 'a6', 'Ke2', 'a5', 'Ke1']) chess.move(san)

    expect(() => chess.move('O-O')).toThrow()
  })

  it('does not allow castling after the rook has moved and returned', () => {
    const chess = new Chess()
    for (const san of ['h4', 'a6', 'Rh3', 'a5', 'Rh1']) chess.move(san)

    expect(() => chess.move('O-O')).toThrow()
  })
})

describe('en passant', () => {
  it('allows en passant immediately after the opponent advances a pawn two squares', () => {
    const chess = new Chess()
    for (const san of ['e4', 'a6', 'e5', 'd5']) chess.move(san)

    expect(chess.move('exd6').san).toBe('exd6')
  })

  it('does not allow en passant one move later', () => {
    const chess = new Chess()
    for (const san of ['e4', 'a6', 'e5', 'd5', 'Nf3', 'Nf6']) chess.move(san)

    expect(() => chess.move('exd6')).toThrow()
  })
})

describe('promotion', () => {
  const promotionFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'

  it.each(['q', 'r', 'b', 'n'] as const)('allows promotion to %s', (piece) => {
    const chess = new Chess(promotionFen)

    const move = chess.move({ from: 'a7', to: 'a8', promotion: piece })

    expect(move.promotion).toBe(piece)
    expect(chess.get('a8')?.type).toBe(piece)
  })

  it('rejects a promotion move without a selected piece', () => {
    const chess = new Chess(promotionFen)

    expect(() => chess.move({ from: 'a7', to: 'a8' })).toThrow()
  })
})

describe('game outcomes', () => {
  it('detects the Scholar’s Mate and awards the win to White', () => {
    const chess = new Chess()
    for (const san of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']) chess.move(san)

    expect(getOutcome(chess)).toEqual({ kind: 'checkmate', winner: 'white' })
  })

  it('detects stalemate', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')

    expect(getOutcome(chess)).toEqual({ kind: 'stalemate', winner: null })
  })

  it('detects insufficient material with king versus king', () => {
    const chess = new Chess('8/8/4k3/8/8/4K3/8/8 w - - 0 1')

    expect(chess.isInsufficientMaterial()).toBe(true)
    expect(getOutcome(chess)).toEqual({ kind: 'insufficientMaterial', winner: null })
  })

  it('detects insufficient material with king and bishop versus king', () => {
    const chess = new Chess('8/8/4k3/8/8/4K3/2B5/8 w - - 0 1')

    expect(chess.isInsufficientMaterial()).toBe(true)
    expect(getOutcome(chess)).toEqual({ kind: 'insufficientMaterial', winner: null })
  })

  it('detects threefold repetition', () => {
    const chess = new Chess()
    for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) {
      chess.move(san)
    }

    expect(chess.isThreefoldRepetition()).toBe(true)
    expect(getOutcome(chess)).toEqual({ kind: 'threefoldRepetition', winner: null })
  })

  it('detects the fifty-move rule', () => {
    const chess = new Chess('4k3/8/8/8/8/8/8/R3K2R w - - 100 51')

    expect(chess.isDrawByFiftyMoves()).toBe(true)
    expect(getOutcome(chess)).toEqual({ kind: 'fiftyMoves', winner: null })
  })

  it('rejects a move that leaves the moving side’s king in check', () => {
    const chess = new Chess('4k3/8/8/8/8/8/4r3/4K2R w - - 0 1')

    expect(() => chess.move({ from: 'h1', to: 'h2' })).toThrow()
  })
})
