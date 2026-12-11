import { STANDARD_START_FEN } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import { classifyAt, countMistakes, formatEvaluation, positionsOf, whiteShare } from './game'

const foolsMate = ['f2f3', 'e7e5', 'g2g4', 'd8h4']

describe('positionsOf', () => {
  it('lists every position with the move that led to it', () => {
    const positions = positionsOf(STANDARD_START_FEN, foolsMate)
    expect(positions).toHaveLength(5)
    expect(positions[0]!.move).toBeNull()
    expect(positions[4]!.move).toMatchObject({ san: 'Qh4#', mover: 'black', uci: 'd8h4' })
    expect(positions[4]!.terminal).toEqual({ evaluation: { mate: -1 }, result: '0-1' })
    expect(positions[3]!.terminal).toBeNull()
  })
})

describe('classifyAt', () => {
  const positions = positionsOf(STANDARD_START_FEN, foolsMate)

  it('judges a move by the drop in evaluation', () => {
    const evaluations = [{ cp: 20 }, { cp: -60 }, { cp: -50 }, { mate: -1 }, { mate: -1 }]
    expect(classifyAt(positions, evaluations, [], 1)).toBe('inaccuracy')
    expect(classifyAt(positions, evaluations, [], 3)).toBe('blunder')
  })

  it('counts the engine move as best and needs both evaluations', () => {
    const evaluations = [{ cp: 20 }, { cp: -60 }, null, null, null]
    expect(classifyAt(positions, evaluations, ['f2f3'], 1)).toBe('best')
    expect(classifyAt(positions, evaluations, [], 2)).toBeNull()
    expect(classifyAt(positions, evaluations, [], 0)).toBeNull()
  })
})

describe('countMistakes', () => {
  it('counts per side', () => {
    const positions = positionsOf(STANDARD_START_FEN, foolsMate)
    expect(countMistakes(positions, [null, 'inaccuracy', 'good', 'blunder', 'best'])).toEqual({
      white: { inaccuracy: 1, mistake: 0, blunder: 1 },
      black: { inaccuracy: 0, mistake: 0, blunder: 0 },
    })
  })
})

describe('evaluation display', () => {
  it('formats pawns and mates', () => {
    expect(formatEvaluation({ cp: 134 })).toBe('+1.3')
    expect(formatEvaluation({ cp: -40 })).toBe('-0.4')
    expect(formatEvaluation({ cp: 0 })).toBe('0.0')
    expect(formatEvaluation({ mate: 3 })).toBe('M3')
    expect(formatEvaluation({ mate: -2 })).toBe('-M2')
  })

  it('gives White half the bar when equal and all of it when mating', () => {
    expect(whiteShare({ cp: 0 })).toBe(0.5)
    expect(whiteShare({ cp: 300 })).toBeGreaterThan(0.7)
    expect(whiteShare({ mate: 4 })).toBe(1)
    expect(whiteShare({ mate: -1 })).toBe(0)
  })
})
