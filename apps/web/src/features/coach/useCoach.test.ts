import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { judgeMove } from './useCoach'

function played(fen: string, san: string) {
  const chess = new Chess(fen)
  const move = chess.move(san)
  return { before: move.before, after: move.after, lan: move.lan, san: move.san }
}

const analysis = (evaluation: { cp: number } | { mate: number }, bestMove: string | null) => ({
  evaluation,
  bestMove,
  pv: bestMove ? [bestMove] : [],
  depth: 12,
})

describe('judgeMove', () => {
  it('praises the engine’s move with full accuracy', () => {
    const move = played(new Chess().fen(), 'e4')
    const judged = judgeMove(move, 0, 'white', analysis({ cp: 30 }, 'e2e4'), analysis({ cp: 20 }, 'e7e5'))
    expect(judged).toMatchObject({ quality: 'best', accuracy: 100, best: null, bestUci: null })
    expect(judged.lines[0]).toEqual({ key: 'quality.best', vars: {} })
  })

  it('explains a queen left where it can be taken and shows the better move', () => {
    const fen = 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 2 3'
    const move = played(fen, 'Qh5')
    const judged = judgeMove(move, 4, 'white', analysis({ cp: 30 }, 'g1f3'), analysis({ cp: -800 }, 'f6h5'))
    expect(judged.quality).toBe('blunder')
    expect(judged.best).toBe('Nf3')
    expect(judged.bestUci).toBe('g1f3')
    expect(judged.lines.map((l) => l.key)).toEqual(['quality.blunder', 'reason.pieceLost', 'better'])
    expect(judged.lines[1]!.vars).toEqual({ piece: 'queen', square: 'h5' })
  })
})
