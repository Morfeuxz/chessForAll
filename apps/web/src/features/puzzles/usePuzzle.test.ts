import { describe, expect, it } from 'vitest'
import { positionAfter, solverColor, toUci } from './usePuzzle'

const puzzle = { fen: 'r6k/p5pp/7N/8/2Q5/8/5PPP/6K1 b - - 0 1', moves: ['a7a6', 'c4g8', 'a8g8', 'h6f7'] }

describe('puzzle helpers', () => {
  it('finds the solver side', () => {
    expect(solverColor(puzzle)).toBe('white')
    expect(solverColor({ fen: '3r2k1/5ppp/8/8/8/8/P4PPP/6K1 w - - 0 1', moves: ['a2a3', 'd8d1'] })).toBe('black')
  })

  it('plays a line from the FEN', () => {
    const chess = positionAfter(puzzle.fen, puzzle.moves)
    expect(chess.isCheckmate()).toBe(true)
    expect(positionAfter(puzzle.fen, []).fen()).toBe(puzzle.fen)
  })

  it('writes UCI', () => {
    expect(toUci({ from: 'e7', to: 'e8', promotion: 'q' })).toBe('e7e8q')
    expect(toUci({ from: 'e2', to: 'e4' })).toBe('e2e4')
  })
})
