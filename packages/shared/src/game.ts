/** Side to move or side of a player. */
export const COLORS = ['white', 'black'] as const
export type Color = (typeof COLORS)[number]

/** Clock settings of a game, e.g. 3+2 is { initialSeconds: 180, incrementSeconds: 2 }. */
export interface TimeControl {
  initialSeconds: number
  incrementSeconds: number
}

/** Rating pools. Each speed has its own Glicko-2 rating. */
export const SPEEDS = ['bullet', 'blitz', 'rapid', 'classical'] as const
export type Speed = (typeof SPEEDS)[number]

/**
 * Speed of a time control, from the estimated length of a 40-move game
 * (initial time + 40 increments): under 3 min bullet, under 8 min blitz,
 * under 25 min rapid, otherwise classical.
 */
export function speedOf(tc: TimeControl): Speed {
  const estimatedSeconds = tc.initialSeconds + 40 * tc.incrementSeconds
  if (estimatedSeconds < 180) return 'bullet'
  if (estimatedSeconds < 480) return 'blitz'
  if (estimatedSeconds < 1500) return 'rapid'
  return 'classical'
}

/** Public data about a player shown in a game. */
export interface PlayerInfo {
  id: string
  username: string
  isGuest: boolean
  /**
   * Rating in the game's speed, rounded; absent for guests. In a rated game it is
   * the rating when the game started.
   */
  rating?: number
  /** The rating is still unreliable (few games); shown with a "?". */
  provisional?: boolean
}

/** Rating change of each player in a rated game, once it has ended. */
export interface RatingDiff {
  white: number
  black: number
}

/**
 * Lifecycle of a game.
 * - waiting: created, waiting for the opponent to join
 * - started: moves are being played
 * - the rest are final states
 */
export const GAME_STATUSES = [
  'waiting',
  'started',
  'aborted',
  'checkmate',
  'resign',
  'timeout',
  'stalemate',
  'draw',
] as const
export type GameStatus = (typeof GAME_STATUSES)[number]

/** PGN result tag. '*' while the game is not over. */
export const GAME_RESULTS = ['1-0', '0-1', '1/2-1/2', '*'] as const
export type GameResult = (typeof GAME_RESULTS)[number]

/**
 * Remaining time of each player, in milliseconds, at `updatedAt` (epoch ms, server time).
 * While `running`, the side to move loses time from `updatedAt` on. The clock only
 * starts running after each side has made its first move.
 */
export interface ClockState {
  whiteMs: number
  blackMs: number
  updatedAt: number
  running: boolean
  /** Server time when this was sent (epoch ms), to correct the client's clock. */
  now: number
}

/** Full state of a game, sent when a player joins or reconnects. */
export interface GameState {
  id: string
  white: PlayerInfo | null
  black: PlayerInfo | null
  timeControl: TimeControl
  speed: Speed
  rated: boolean
  /** FEN of the starting position (standard start unless set up from a position). */
  initialFen: string
  /** FEN of the current position. */
  fen: string
  /** Moves in UCI notation (e.g. "e2e4", "e7e8q"), in order. */
  moves: string[]
  clock: ClockState | null
  status: GameStatus
  result: GameResult
  winner: Color | null
  /** Side with a pending draw offer, if any. */
  drawOffer: Color | null
  /** Set when a rated game has ended and the ratings were updated. */
  ratingDiff: RatingDiff | null
}

export const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export function isFinished(status: GameStatus): boolean {
  return status !== 'waiting' && status !== 'started'
}

/** Limits for a game's clock: up to 3 hours plus 3 minutes per move, and never 0+0. */
export const TIME_CONTROL_LIMITS = { maxInitialSeconds: 3 * 60 * 60, maxIncrementSeconds: 180 } as const

export function isValidTimeControl(tc: TimeControl): boolean {
  const { initialSeconds: initial, incrementSeconds: increment } = tc
  return (
    Number.isInteger(initial) &&
    Number.isInteger(increment) &&
    initial >= 0 &&
    increment >= 0 &&
    initial <= TIME_CONTROL_LIMITS.maxInitialSeconds &&
    increment <= TIME_CONTROL_LIMITS.maxIncrementSeconds &&
    initial + increment > 0
  )
}
