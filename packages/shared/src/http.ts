import type { Color, Speed, TimeControl } from './game.ts'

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

/** GET /api/me/ratings: one entry per speed played (none yet: empty list). */
export interface RatingsResponse {
  ratings: RatingInfo[]
}
