import { describe, expect, it } from 'vitest'
import { BOT_LEVELS, isBotLevel, limitsFor } from './levels'
import { parseBestMoveLine, parseUciMove } from './uci'

describe('parseUciMove', () => {
  it('parses normal moves and promotions', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' })
    expect(parseUciMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
  })

  it('rejects anything else', () => {
    expect(parseUciMove('(none)')).toBeNull()
    expect(parseUciMove('e2e9')).toBeNull()
    expect(parseUciMove('e7e8k')).toBeNull()
  })
})

describe('parseBestMoveLine', () => {
  it('reads the best move and ignores other lines', () => {
    expect(parseBestMoveLine('bestmove g1f3 ponder d7d5')).toBe('g1f3')
    expect(parseBestMoveLine('bestmove (none)')).toBe('(none)')
    expect(parseBestMoveLine('info depth 10 score cp 30')).toBeNull()
  })
})

describe('bot levels', () => {
  it('get stronger with each level', () => {
    for (let i = 1; i < BOT_LEVELS.length; i++) {
      const weaker = limitsFor(BOT_LEVELS[i - 1]!)
      const stronger = limitsFor(BOT_LEVELS[i]!)
      expect(stronger.skill).toBeGreaterThan(weaker.skill)
      expect(stronger.depth).toBeGreaterThan(weaker.depth)
    }
    expect(limitsFor(8).skill).toBe(20)
  })

  it('validates level numbers', () => {
    expect(isBotLevel(1)).toBe(true)
    expect(isBotLevel(9)).toBe(false)
  })
})
