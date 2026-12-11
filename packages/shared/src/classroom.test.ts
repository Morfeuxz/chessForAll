import { describe, expect, it } from 'vitest'
import { CLASS_MAX_ARROWS, cleanArrows } from './classroom.ts'

describe('cleanArrows', () => {
  it('accepts square pairs and refuses anything else', () => {
    expect(cleanArrows([['e2', 'e4']])).toEqual([['e2', 'e4']])
    expect(cleanArrows([])).toEqual([])
    expect(cleanArrows('e2e4')).toBeNull()
    expect(cleanArrows([['e2', 'e2']])).toBeNull()
    expect(cleanArrows([['e2', 'i9']])).toBeNull()
    expect(cleanArrows([['e2']])).toBeNull()
    expect(cleanArrows(Array.from({ length: CLASS_MAX_ARROWS + 1 }, () => ['a1', 'a2']))).toBeNull()
  })
})
