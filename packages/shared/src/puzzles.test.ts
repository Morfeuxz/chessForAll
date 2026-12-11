import { describe, expect, it } from 'vitest'
import { puzzleVerdict, uciMove } from './puzzles.ts'

// Black blunders with ...a6; White mates in two: Qg8+ Rxg8 Nf7#.
const smothered = {
  fen: 'r6k/p5pp/7N/8/2Q5/8/5PPP/6K1 b - - 0 1',
  moves: ['a7a6', 'c4g8', 'a8g8', 'h6f7'],
}
// Not a tactic, only a sequence of moves: the solver is Black.
const quiet = {
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
}

describe('puzzleVerdict', () => {
  it('is correct while the solution is followed', () => {
    expect(puzzleVerdict(smothered, [])).toBe('correct')
    expect(puzzleVerdict(smothered, ['c4g8'])).toBe('correct')
  })

  it('is solved when the last move is played', () => {
    expect(puzzleVerdict(smothered, ['c4g8', 'h6f7'])).toBe('solved')
    expect(puzzleVerdict(quiet, ['e7e5'])).toBe('correct')
  })

  it('is solved by the last solution move even without checkmate', () => {
    const puzzle = { fen: quiet.fen, moves: ['e2e4', 'e7e5'] }
    expect(puzzleVerdict(puzzle, ['e7e5'])).toBe('solved')
  })

  it('is wrong for another move, or an illegal move', () => {
    expect(puzzleVerdict(smothered, ['c4c5'])).toBe('wrong')
    expect(puzzleVerdict(smothered, ['c4c8'])).toBe('wrong')
    expect(puzzleVerdict(smothered, ['x'])).toBe('wrong')
  })

  it('accepts another checkmate', () => {
    // Qg7#, Qg8#, Qh1# and Qh2# all mate; the solution names Qg7#.
    const puzzle = { fen: '7k/5K2/8/8/1p6/8/8/6Q1 b - - 0 1', moves: ['b4b3', 'g1g7'] }
    expect(puzzleVerdict(puzzle, ['g1g7'])).toBe('solved')
    expect(puzzleVerdict(puzzle, ['g1h1'])).toBe('solved')
    expect(puzzleVerdict(puzzle, ['g1g6'])).toBe('wrong')
  })

  it('is wrong for a broken puzzle', () => {
    expect(puzzleVerdict({ fen: 'not a fen', moves: ['e2e4'] }, [])).toBe('wrong')
  })
})

describe('uciMove', () => {
  it('reads promotions', () => {
    expect(uciMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
    expect(uciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' })
    expect(() => uciMove('e2')).toThrow()
  })
})
