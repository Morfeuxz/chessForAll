/**
 * Fixed-window counter: at most `limit` hits per key in each window.
 * In memory, so each server process counts on its own (enough for one VM).
 */
export class RateLimiter {
  readonly limit: number
  readonly windowMs: number
  private readonly hits = new Map<string, { count: number; resetAt: number }>()
  private readonly now: () => number

  constructor(limit: number, windowMs: number, now: () => number = Date.now) {
    this.limit = limit
    this.windowMs = windowMs
    this.now = now
  }

  /** Counts one hit; returns how many ms to wait when the key is over the limit, else 0. */
  hit(key: string): number {
    const now = this.now()
    const entry = this.hits.get(key)
    if (!entry || entry.resetAt <= now) {
      if (this.hits.size > 10_000) this.prune(now)
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs })
      return 0
    }
    entry.count += 1
    return entry.count > this.limit ? entry.resetAt - now : 0
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key)
  }
}

/** Limits per client IP for the HTTP API. */
export const HTTP_LIMITS = {
  /** Every /api request. */
  api: { limit: 300, windowMs: 60_000 },
  /** Sign-in, sign-up and guest creation: slows down password guessing. */
  auth: { limit: 10, windowMs: 60_000 },
} as const

/** Auth routes that create a session (POST only). */
export const AUTH_SENSITIVE = /^\/api\/auth\/(sign-in|sign-up|change-password|reset-password)/

/** Socket.IO events per connection. */
export const SOCKET_LIMIT = { limit: 50, windowMs: 10_000 } as const
/** Largest Socket.IO message in bytes; moves and chat lines are far smaller. */
export const SOCKET_MAX_BYTES = 16 * 1024
/** Largest HTTP body in bytes; the API only takes small JSON objects. */
export const HTTP_BODY_LIMIT = 64 * 1024
