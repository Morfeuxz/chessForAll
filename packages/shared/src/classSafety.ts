/**
 * Safety rules for live classes (task C3.5, docs/aulas-seguranca.md).
 * One place for the ages, so the server and the screens agree.
 */

/** Below this age a member cannot join live classes (lessons and puzzles stay open). */
export const CLASS_MIN_AGE = 13
/** From this age a member is an adult: can teach and join closed classes. */
export const ADULT_AGE = 18

export type AgeGroup = 'unknown' | 'child' | 'minor' | 'adult'

/** Open classes: any member can watch, and everything is recorded. Closed: invited students only. */
export const CLASS_VISIBILITIES = ['open', 'closed'] as const
export type ClassVisibility = (typeof CLASS_VISIBILITIES)[number]

/** GET and PUT /api/me/age */
export interface AgeResponse {
  birthYear: number | null
  ageGroup: AgeGroup
}

/** PUT /api/me/age */
export interface AgeRequest {
  birthYear: number
}

export function isValidBirthYear(year: unknown, now: Date = new Date()): year is number {
  return typeof year === 'number' && Number.isInteger(year) && year >= 1900 && year <= now.getUTCFullYear()
}

/**
 * Age group from the birth year alone. Without the birthday we count the
 * younger age (a member born in 2010 is 15 for all of 2026 until proven 16),
 * so a minor is never taken for an adult.
 */
export function ageGroup(birthYear: number | null, now: Date = new Date()): AgeGroup {
  if (birthYear === null || !isValidBirthYear(birthYear, now)) return 'unknown'
  const age = now.getUTCFullYear() - birthYear - 1
  if (age < CLASS_MIN_AGE) return 'child'
  if (age < ADULT_AGE) return 'minor'
  return 'adult'
}

/** Whether a member may join a class as a student, and why not. */
export function classAccess(group: AgeGroup, visibility: ClassVisibility): 'ok' | 'needs_birth_year' | 'too_young' | 'open_only' {
  if (group === 'unknown') return 'needs_birth_year'
  if (group === 'child') return 'too_young'
  if (group === 'minor' && visibility !== 'open') return 'open_only'
  return 'ok'
}

/** Only adults teach. */
export function canTeach(group: AgeGroup): boolean {
  return group === 'adult'
}

/**
 * Whether two players may use the game chat, which only the two of them see.
 * There are no private messages with children or minors on the site
 * (docs/aulas-seguranca.md), so the chat is off when either one is under 18.
 */
export function canChatPrivately(a: AgeGroup, b: AgeGroup): boolean {
  const young = (group: AgeGroup) => group === 'child' || group === 'minor'
  return !young(a) && !young(b)
}
