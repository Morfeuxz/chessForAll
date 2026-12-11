import { describe, expect, it } from 'vitest'
import { DEFAULT_GLICKO, glicko2, MIN_DEVIATION, rateGame } from './glicko2.ts'

describe('glicko2', () => {
  it('matches the example in Glickman’s paper', () => {
    const next = glicko2({ rating: 1500, deviation: 200, volatility: 0.06 }, [
      { opponent: { rating: 1400, deviation: 30, volatility: 0.06 }, score: 1 },
      { opponent: { rating: 1550, deviation: 100, volatility: 0.06 }, score: 0 },
      { opponent: { rating: 1700, deviation: 300, volatility: 0.06 }, score: 0 },
    ])
    expect(next.rating).toBeCloseTo(1464.06, 1)
    expect(next.deviation).toBeCloseTo(151.52, 1)
    expect(next.volatility).toBeCloseTo(0.06, 4)
  })

  it('only widens the deviation without games', () => {
    const next = glicko2({ rating: 1700, deviation: 100, volatility: 0.06 }, [])
    expect(next.rating).toBe(1700)
    expect(next.deviation).toBeGreaterThan(100)
  })
})

describe('rateGame', () => {
  it('is symmetric between two new players', () => {
    const winner = rateGame(DEFAULT_GLICKO, DEFAULT_GLICKO, 1)
    const loser = rateGame(DEFAULT_GLICKO, DEFAULT_GLICKO, 0)
    expect(winner.rating - 1500).toBeCloseTo(1500 - loser.rating, 6)
    expect(winner.rating).toBeGreaterThan(1600)
    expect(rateGame(DEFAULT_GLICKO, DEFAULT_GLICKO, 0.5).rating).toBeCloseTo(1500, 6)
  })

  it('keeps the deviation at or above the minimum', () => {
    let player = { rating: 1500, deviation: MIN_DEVIATION, volatility: 0.06 }
    for (let i = 0; i < 20; i++) player = rateGame(player, { rating: 1500, deviation: 50, volatility: 0.06 }, 0.5)
    expect(player.deviation).toBeGreaterThanOrEqual(MIN_DEVIATION)
  })

  it('moves an established rating less than a new one', () => {
    const established = rateGame({ rating: 1500, deviation: 60, volatility: 0.06 }, DEFAULT_GLICKO, 1)
    const fresh = rateGame(DEFAULT_GLICKO, { rating: 1500, deviation: 60, volatility: 0.06 }, 1)
    expect(established.rating - 1500).toBeLessThan(fresh.rating - 1500)
  })
})
