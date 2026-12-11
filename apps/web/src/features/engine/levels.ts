/** Bot strength levels shown to the player (1 = beginner, 8 = strongest). */
export const BOT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8] as const
export type BotLevel = (typeof BOT_LEVELS)[number]

export interface SearchLimits {
  /** Stockfish "Skill Level" option, 0 to 20. Lower levels pick worse moves on purpose. */
  skill: number
  /** Maximum search depth in plies. */
  depth: number
  /** Maximum thinking time per move, in milliseconds. */
  movetimeMs: number
}

const LIMITS: Record<BotLevel, SearchLimits> = {
  1: { skill: 0, depth: 1, movetimeMs: 50 },
  2: { skill: 3, depth: 2, movetimeMs: 100 },
  3: { skill: 6, depth: 3, movetimeMs: 150 },
  4: { skill: 9, depth: 5, movetimeMs: 200 },
  5: { skill: 12, depth: 7, movetimeMs: 300 },
  6: { skill: 15, depth: 9, movetimeMs: 400 },
  7: { skill: 18, depth: 12, movetimeMs: 600 },
  8: { skill: 20, depth: 18, movetimeMs: 1000 },
}

export function limitsFor(level: BotLevel): SearchLimits {
  return LIMITS[level]
}

export function isBotLevel(value: number): value is BotLevel {
  return (BOT_LEVELS as readonly number[]).includes(value)
}
