import type { TeacherInfo } from './teachers.ts'
import type { Color, GameResult, GameStatus, PlayerInfo, RatingDiff, Speed, TimeControl } from './game.ts'
import type { FriendshipStatus } from './friends.ts'
import type { PuzzleRatingInfo } from './puzzles.ts'

/** POST /api/games: creates a game and seats the creator. Share /jogar/:id to invite. */
export interface CreateGameRequest {
  timeControl: TimeControl
  /** Creator's side. */
  color: Color | 'random'
}

export interface CreateGameResponse {
  id: string
}

/** Error body of every /api route outside /api/auth. */
export interface ErrorResponse {
  error: { code: string; message: string }
}

/** GET /health */
export interface HealthResponse {
  status: 'ok'
  version: string
  uptimeSeconds: number
}

/** The signed-in user, as the frontend sees it. Guests are anonymous accounts. */
export interface SessionUser {
  id: string
  /** Unique handle; null for guests. */
  username: string | null
  /** Name shown in games (the username for registered users, "GuestNNNN" for guests). */
  displayName: string
  isGuest: boolean
}

/** GET /api/me */
export interface MeResponse {
  user: SessionUser | null
}

export type OAuthProvider = 'github' | 'google'

/** GET /api/config: what this server offers, so the frontend shows only what works. */
export interface ConfigResponse {
  accounts: {
    /** False when the server runs without a database. */
    enabled: boolean
    /** Social sign-in providers with keys configured. */
    providers: OAuthProvider[]
  }
}

/** A user's rating in one speed. */
export interface RatingInfo {
  speed: Speed
  /** Rounded Glicko-2 rating. */
  rating: number
  /** Rounded rating deviation (uncertainty). */
  deviation: number
  games: number
  provisional: boolean
}

/**
 * GET /api/me/ratings: one entry per speed played (none yet: empty list), and
 * the puzzle rating (null before the first rated puzzle).
 */
export interface RatingsResponse {
  ratings: RatingInfo[]
  puzzle: PuzzleRatingInfo | null
}

/** A finished game in a list (no moves). */
export interface GameSummary {
  id: string
  white: PlayerInfo | null
  black: PlayerInfo | null
  timeControl: TimeControl
  speed: Speed
  rated: boolean
  status: GameStatus
  result: GameResult
  winner: Color | null
  ratingDiff: RatingDiff | null
  /** Number of half-moves played. */
  plies: number
  /** ISO 8601. */
  endedAt: string | null
  createdAt: string
}

/**
 * GET /api/me/games?before=<cursor>&limit=<1-50>: the signed-in user's finished
 * games (aborted ones left out), newest first. Pass `next` as `before` for more.
 */
export interface GamesResponse {
  games: GameSummary[]
  next: string | null
}

/** GET /api/users/:username: public profile of a member (guests have none). */
export interface PublicProfileResponse {
  user: {
    id: string
    username: string
    /** ISO 8601. */
    createdAt: string
  }
  ratings: RatingInfo[]
  puzzle: PuzzleRatingInfo | null
  /** Finished games (aborted ones left out). */
  stats: { games: number; wins: number; losses: number; draws: number }
  /** How the signed-in member relates to this one; null for visitors, guests and oneself. */
  friendship: FriendshipStatus | null
  /** The signed-in member blocked this one (false for visitors, guests and oneself). */
  blocked: boolean
  /** Present when this member is an approved volunteer teacher. */
  teacher: Omit<TeacherInfo, 'username'> | null
}
