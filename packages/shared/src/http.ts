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
