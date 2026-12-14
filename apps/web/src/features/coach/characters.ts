import type { BotLevel } from '../engine/levels'

/**
 * Coaches the player can pick. They share the same sentences; each has its
 * own look, greeting and the bot level it suggests. Names and greetings are
 * in the translations, under coach.characters.<id>.
 */
export const COACH_CHARACTERS = [
  { id: 'nina', initial: 'N', className: 'bg-emerald-600', level: 1 },
  { id: 'rafa', initial: 'R', className: 'bg-sky-600', level: 3 },
  { id: 'ivo', initial: 'I', className: 'bg-violet-600', level: 5 },
] as const satisfies readonly { id: string; initial: string; className: string; level: BotLevel }[]

export type CoachCharacterId = (typeof COACH_CHARACTERS)[number]['id']
export type CoachCharacter = (typeof COACH_CHARACTERS)[number]
