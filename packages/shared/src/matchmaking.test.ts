import { describe, expect, it } from 'vitest'
import { isValidTimeControl } from './game.ts'
import { findPool, SEEK_POOLS } from './matchmaking.ts'

describe('SEEK_POOLS', () => {
  it('has unique ids and valid time controls', () => {
    expect(new Set(SEEK_POOLS.map((p) => p.id)).size).toBe(SEEK_POOLS.length)
    for (const p of SEEK_POOLS) expect(isValidTimeControl(p.timeControl)).toBe(true)
  })

  it('covers bullet, blitz and rapid', () => {
    expect(findPool('1+0')?.speed).toBe('bullet')
    expect(findPool('3+2')?.speed).toBe('blitz')
    expect(findPool('10+5')?.speed).toBe('rapid')
    expect(findPool('3+2')?.timeControl).toEqual({ initialSeconds: 180, incrementSeconds: 2 })
  })

  it('finds nothing for an unknown id', () => {
    expect(findPool('4+4')).toBeUndefined()
  })
})
