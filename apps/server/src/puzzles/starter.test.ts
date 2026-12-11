import { Chess } from 'chess.js'
import { puzzleVerdict, uciMove } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import { STARTER_PUZZLES } from './starter.ts'

const lan = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

function matingMoves(chess: Chess): string[] {
  return chess
    .moves({ verbose: true })
    .filter((m) => {
      chess.move(m)
      const mate = chess.isCheckmate()
      chess.undo()
      return mate
    })
    .map(lan)
}

/** First moves that force mate on the next move against every defence. */
function mateInTwoKeys(chess: Chess): string[] {
  return chess
    .moves({ verbose: true })
    .filter((m) => {
      chess.move(m)
      const forced =
        !chess.isGameOver() &&
        chess.moves({ verbose: true }).every((d) => {
          chess.move(d)
          const ok = matingMoves(chess).length > 0
          chess.undo()
          return ok
        })
      chess.undo()
      return forced
    })
    .map(lan)
}

describe('starter puzzles', () => {
  it('have unique ids that cannot clash with Lichess ids', () => {
    const ids = STARTER_PUZZLES.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^cfa-\d+$/)
  })

  for (const puzzle of STARTER_PUZZLES) {
    it(`${puzzle.id} has exactly one solution`, () => {
      const chess = new Chess(puzzle.fen)
      chess.move(uciMove(puzzle.moves[0]!))
      if (puzzle.themes.includes('mateIn1')) {
        expect(matingMoves(chess)).toEqual([puzzle.moves[1]])
      } else {
        expect(matingMoves(chess)).toEqual([])
        expect(mateInTwoKeys(chess)).toEqual([puzzle.moves[1]])
      }
      const solverMoves = puzzle.moves.filter((_, i) => i % 2 === 1)
      expect(puzzleVerdict(puzzle, solverMoves)).toBe('solved')
    })
  }
})
