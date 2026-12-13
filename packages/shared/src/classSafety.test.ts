import { describe, expect, it } from 'vitest'
import { ageGroup, canChatPrivately, canTeach, classAccess, isValidBirthYear } from './classSafety.ts'

const now = new Date('2026-12-11T12:00:00Z')

describe('ageGroup', () => {
  it('counts the younger age when only the year is known', () => {
    expect(ageGroup(2013, now)).toBe('child') // 12 or 13: treated as 12
    expect(ageGroup(2012, now)).toBe('minor') // 13 or 14
    expect(ageGroup(2008, now)).toBe('minor') // 17 or 18: treated as 17
    expect(ageGroup(2007, now)).toBe('adult')
    expect(ageGroup(null, now)).toBe('unknown')
    expect(ageGroup(2030, now)).toBe('unknown')
  })

  it('validates birth years', () => {
    expect(isValidBirthYear(1990, now)).toBe(true)
    expect(isValidBirthYear(1899, now)).toBe(false)
    expect(isValidBirthYear(2027, now)).toBe(false)
    expect(isValidBirthYear(1990.5, now)).toBe(false)
    expect(isValidBirthYear('1990', now)).toBe(false)
  })
})

describe('classAccess', () => {
  it('keeps children out, minors in open classes only', () => {
    expect(classAccess('unknown', 'open')).toBe('needs_birth_year')
    expect(classAccess('child', 'open')).toBe('too_young')
    expect(classAccess('minor', 'open')).toBe('ok')
    expect(classAccess('minor', 'closed')).toBe('open_only')
    expect(classAccess('adult', 'closed')).toBe('ok')
  })

  it('lets only adults teach', () => {
    expect(canTeach('adult')).toBe(true)
    expect(canTeach('minor')).toBe(false)
    expect(canTeach('unknown')).toBe(false)
  })
})

describe('canChatPrivately', () => {
  it('turns the game chat off when a player is under 18', () => {
    expect(canChatPrivately('adult', 'adult')).toBe(true)
    expect(canChatPrivately('adult', 'unknown')).toBe(true)
    expect(canChatPrivately('adult', 'minor')).toBe(false)
    expect(canChatPrivately('child', 'adult')).toBe(false)
    expect(canChatPrivately('minor', 'minor')).toBe(false)
  })
})
