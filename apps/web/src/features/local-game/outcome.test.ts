import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { getOutcome, sideToMove } from './outcome'

describe('getOutcome', () => {
  it('is null at the start', () => {
    expect(getOutcome(new Chess())).toBeNull()
  })

  it('detects checkmate and the winner (fool’s mate)', () => {
    const chess = new Chess()
    for (const san of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(san)
    expect(getOutcome(chess)).toEqual({ kind: 'checkmate', winner: 'black' })
  })

  it('detects stalemate', () => {
    const chess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    expect(getOutcome(chess)).toEqual({ kind: 'stalemate', winner: null })
  })

  it('detects insufficient material', () => {
    const chess = new Chess('8/8/4k3/8/8/4K3/8/8 w - - 0 1')
    expect(getOutcome(chess)).toEqual({ kind: 'insufficientMaterial', winner: null })
  })
})

describe('sideToMove', () => {
  it('alternates after each move', () => {
    const chess = new Chess()
    expect(sideToMove(chess)).toBe('white')
    chess.move('e4')
    expect(sideToMove(chess)).toBe('black')
  })
})
