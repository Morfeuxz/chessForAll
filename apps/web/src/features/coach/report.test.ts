import { STANDARD_START_FEN } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import { positionsOf } from '../analysis/game'
import { buildReport } from './report'

describe('buildReport', () => {
  // 1.f3 e5 2.g4?? Qh4#
  const positions = positionsOf(STANDARD_START_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])
  const evaluations = [{ cp: 30 }, { cp: -40 }, { cp: -30 }, { mate: -1 }, { mate: -1 }]
  const bestMoves = ['e2e4', 'e7e5', 'd2d4', 'd8h4', null]

  it('judges every analysed move and finds the decisive moment', () => {
    const report = buildReport(positions, evaluations, bestMoves)
    expect(report.moves[0]).toBeNull()
    expect(report.moves.slice(1).map((m) => m?.quality)).toEqual(['inaccuracy', 'best', 'blunder', 'best'])
    expect(report.moments).toHaveLength(1)
    expect(report.moments[0]).toMatchObject({ index: 3, san: 'g4', best: 'd4' })
    expect(report.summary.black.accuracy).toBe(100)
    expect(report.summary.white.counts.blunder).toBe(1)
    expect(report.curve[0]).toBeGreaterThan(50)
    expect(report.curve[4]).toBe(0)
  })

  it('leaves moves out until both positions are analysed', () => {
    const report = buildReport(positions, [{ cp: 30 }, null, null, null, null], bestMoves)
    expect(report.moves.every((m) => m === null)).toBe(true)
    expect(report.summary.white.accuracy).toBeNull()
  })
})
