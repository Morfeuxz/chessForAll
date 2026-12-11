/**
 * Waiting list of each matchmaking pool. `seek` is atomic: it takes the user
 * out of any pool they were in, then either pops the oldest other user of the
 * pool (a pairing) or leaves the user waiting.
 */
export interface MatchQueue {
  /** Returns the opponent taken from the pool, or null when the user now waits. */
  seek(pool: string, userId: string): Promise<string | null>
  cancel(userId: string): Promise<void>
  /** Puts the user at the back of the pool without pairing (an opponent they could not play). */
  wait(pool: string, userId: string): Promise<void>
  /** Pool the user is waiting in, if any. */
  poolOf(userId: string): Promise<string | null>
  /** Empties every pool (on startup: nobody is connected yet). */
  clear(): Promise<void>
  close(): Promise<void>
}

/** In-memory queue: one server process, used without REDIS_URL and in tests. */
export class MemoryQueue implements MatchQueue {
  private pools = new Map<string, string[]>()
  private seekers = new Map<string, string>()

  async seek(pool: string, userId: string): Promise<string | null> {
    await this.cancel(userId)
    const waiting = this.pools.get(pool) ?? []
    const opponent = waiting.shift()
    if (opponent !== undefined) {
      this.seekers.delete(opponent)
      return opponent
    }
    waiting.push(userId)
    this.pools.set(pool, waiting)
    this.seekers.set(userId, pool)
    return null
  }

  async wait(pool: string, userId: string): Promise<void> {
    await this.cancel(userId)
    this.pools.set(pool, [...(this.pools.get(pool) ?? []), userId])
    this.seekers.set(userId, pool)
  }

  async cancel(userId: string): Promise<void> {
    const pool = this.seekers.get(userId)
    if (pool === undefined) return
    this.seekers.delete(userId)
    const waiting = this.pools.get(pool) ?? []
    this.pools.set(
      pool,
      waiting.filter((id) => id !== userId),
    )
  }

  async poolOf(userId: string): Promise<string | null> {
    return this.seekers.get(userId) ?? null
  }

  async clear(): Promise<void> {
    this.pools.clear()
    this.seekers.clear()
  }

  async close(): Promise<void> {}
}
