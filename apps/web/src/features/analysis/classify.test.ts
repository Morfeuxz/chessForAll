import { describe, expect, it } from 'vitest'
import { classifyMove } from './classify'

describe('classifyMove', () => {
  it('classifies a move without evaluation loss as best', () => {
    expect(classifyMove({ cp: 100 }, { cp: 100 }, 'white')).toBe('best')
  })

  it('classifies a loss of 30 centipawns as good', () => {
    expect(classifyMove({ cp: 100 }, { cp: 70 }, 'white')).toBe('good')
  })

  it('classifies a loss of 80 centipawns as an inaccuracy', () => {
    expect(classifyMove({ cp: 100 }, { cp: 20 }, 'white')).toBe('inaccuracy')
  })

  it('classifies a loss of 200 centipawns as a mistake', () => {
    expect(classifyMove({ cp: 100 }, { cp: -100 }, 'white')).toBe('mistake')
  })

  it('classifies a loss of 500 centipawns as a blunder', () => {
    expect(classifyMove({ cp: 500 }, { cp: 0 }, 'white')).toBe('blunder')
  })

  it('evaluates the same loss from Black’s point of view', () => {
    expect(classifyMove({ cp: -100 }, { cp: -130 }, 'black')).toBe('good')
  })

  it('classifies letting a forced mate escape as a blunder', () => {
    expect(classifyMove({ mate: 3 }, { cp: 0 }, 'white')).toBe('blunder')
  })

  it('classifies allowing the opponent to force mate as a blunder', () => {
    expect(classifyMove({ cp: 0 }, { mate: -2 }, 'white')).toBe('blunder')
  })

  it('clamps already winning evaluations before calculating the loss', () => {
    expect(classifyMove({ cp: 1_500 }, { cp: 1_100 }, 'white')).toBe('best')
  })
})
