import { findPool, type SeekMatchedEvent } from '@chessforall/shared'
import type { FastifyBaseLogger } from 'fastify'
import type { GameService, Result } from '../games/service.ts'
import type { MatchQueue } from './queue.ts'

export interface MatchmakerDeps {
  queue: MatchQueue
  games: Pick<GameService, 'createMatch'>
  /** Whether the user still has an open connection (stale seeks are skipped). */
  isOnline(userId: string): boolean
  /** Whether these two may play each other (not when one blocked the other). */
  canPair?(a: string, b: string): Promise<boolean>
  /** Sends the pairing to every connection of the user. */
  notify(userId: string, event: SeekMatchedEvent): void
  log: FastifyBaseLogger
}

/** Pairs players who seek the same pool, first come, first served. */
export class Matchmaker {
  private readonly deps: MatchmakerDeps

  constructor(deps: MatchmakerDeps) {
    this.deps = deps
  }

  async seek(userId: string | null, poolId: string): Promise<Result> {
    if (userId === null) return { ok: false, error: { code: 'unauthorized', message: 'Sign in or play as a guest first' } }
    const pool = findPool(poolId)
    if (!pool) return { ok: false, error: { code: 'bad_request', message: 'Unknown pool' } }

    const { queue, games, isOnline, canPair, notify, log } = this.deps
    // Opponents this user may not play: they go back to the pool afterwards.
    const skipped: string[] = []
    try {
      for (;;) {
        const opponent = await queue.seek(pool.id, userId)
        if (opponent === null) return { ok: true, data: undefined }
        // Someone who left without cancelling (e.g. a crash): drop them and try again.
        if (!isOnline(opponent)) continue
        if (canPair && !(await canPair(userId, opponent))) {
          skipped.push(opponent)
          continue
        }

        const [white, black] = Math.random() < 0.5 ? [userId, opponent] : [opponent, userId]
        const gameId = await games.createMatch(white, black, pool.timeControl)
        log.info({ gameId, pool: pool.id }, 'players paired')
        for (const id of [userId, opponent]) notify(id, { pool: pool.id, gameId })
        return { ok: true, data: undefined }
      }
    } finally {
      for (const id of skipped) await queue.wait(pool.id, id)
    }
  }

  async cancel(userId: string | null): Promise<Result> {
    if (userId !== null) await this.deps.queue.cancel(userId)
    return { ok: true, data: undefined }
  }
}
