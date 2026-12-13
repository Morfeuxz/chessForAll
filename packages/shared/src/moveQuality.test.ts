import { describe, expect, it } from 'vitest'
import { centipawnLoss, classifyMove, moveAccuracy, summarizeGame, winChance } from './moveQuality.ts'

describe('classifyMove', () => {
  it('keeps the /analisar limits for the usual qualities', () => {
    expect(classifyMove({ cp: 100 }, { cp: 100 }, 'white')).toBe('best')
    expect(classifyMove({ cp: 100 }, { cp: 70 }, 'white')).toBe('good')
    expect(classifyMove({ cp: 100 }, { cp: 20 }, 'white')).toBe('inaccuracy')
    expect(classifyMove({ cp: 100 }, { cp: -100 }, 'white')).toBe('mistake')
    expect(classifyMove({ cp: 500 }, { cp: 0 }, 'white')).toBe('blunder')
  })

  it('judges Black from Black’s side', () => {
    expect(classifyMove({ cp: -100 }, { cp: -70 }, 'black')).toBe('good')
    expect(classifyMove({ cp: 0 }, { cp: 400 }, 'black')).toBe('blunder')
  })

  it('treats missing a forced mate and allowing one as blunders', () => {
    expect(classifyMove({ mate: 3 }, { cp: 0 }, 'white')).toBe('blunder')
    expect(classifyMove({ cp: 0 }, { mate: -2 }, 'white')).toBe('blunder')
  })

  it('caps evaluations so small slips in a won game stay fine', () => {
    expect(classifyMove({ cp: 1_500 }, { cp: 1_100 }, 'white')).toBe('best')
  })

  it('never calls the engine’s first choice worse than best', () => {
    expect(classifyMove({ cp: 100 }, { cp: 40 }, 'white', { engineBest: true })).toBe('best')
  })

  it('calls a sound sacrifice brilliant', () => {
    expect(classifyMove({ cp: 50 }, { cp: 60 }, 'white', { sacrifice: true })).toBe('brilliant')
  })

  it('does not call a sacrifice brilliant when it loses or the game was already won', () => {
    expect(classifyMove({ cp: 50 }, { cp: -200 }, 'white', { sacrifice: true })).toBe('mistake')
    expect(classifyMove({ cp: 900 }, { cp: 900 }, 'white', { sacrifice: true })).toBe('best')
    expect(classifyMove({ cp: -400 }, { cp: -400 }, 'white', { sacrifice: true })).toBe('best')
  })
})

describe('centipawnLoss', () => {
  it('is never negative when the move improves the position', () => {
    expect(centipawnLoss({ cp: 0 }, { cp: 200 }, 'white')).toBe(0)
    expect(centipawnLoss({ cp: 0 }, { cp: 200 }, 'black')).toBe(200)
  })
})

describe('winChance', () => {
  it('is 50 for an equal position and mirrors between the sides', () => {
    expect(winChance({ cp: 0 }, 'white')).toBe(50)
    expect(winChance({ cp: 300 }, 'white') + winChance({ cp: 300 }, 'black')).toBeCloseTo(100)
  })

  it('is 100 or 0 with a forced mate', () => {
    expect(winChance({ mate: 2 }, 'white')).toBe(100)
    expect(winChance({ mate: 2 }, 'black')).toBe(0)
    expect(winChance({ mate: -1 }, 'black')).toBe(100)
  })
})

describe('moveAccuracy', () => {
  it('is 100 when nothing was lost and drops with the winning chance', () => {
    expect(moveAccuracy({ cp: 30 }, { cp: 30 }, 'white')).toBe(100)
    const slip = moveAccuracy({ cp: 30 }, { cp: -30 }, 'white')
    const blunder = moveAccuracy({ cp: 30 }, { cp: -500 }, 'white')
    expect(slip).toBeLessThan(100)
    expect(slip).toBeGreaterThan(50)
    expect(blunder).toBeLessThan(25)
  })

  it('is 0 after walking into a forced mate from a winning position', () => {
    expect(moveAccuracy({ mate: 1 }, { mate: -1 }, 'white')).toBe(0)
  })
})

describe('summarizeGame', () => {
  it('averages accuracy and counts qualities per side', () => {
    const summary = summarizeGame([
      { mover: 'white', quality: 'best', accuracy: 100 },
      { mover: 'black', quality: 'blunder', accuracy: 10 },
      { mover: 'white', quality: 'inaccuracy', accuracy: 75 },
    ])
    expect(summary.white.accuracy).toBe(87.5)
    expect(summary.white.counts).toMatchObject({ best: 1, inaccuracy: 1, blunder: 0 })
    expect(summary.black).toMatchObject({ accuracy: 10, counts: { blunder: 1 } })
  })

  it('has no accuracy for a side without moves', () => {
    expect(summarizeGame([]).black.accuracy).toBeNull()
  })
})
