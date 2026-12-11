import type { Ack } from '@chessforall/shared'
import type { Matchmaker } from '../matchmaking/service.ts'
import type { GameSocket } from './games.ts'

/** Room with every connection of one user. */
export const userRoom = (userId: string) => `user:${userId}`

const unavailable = { ok: false as const, error: { code: 'not_found' as const, message: 'Matchmaking is not available' } }
const failed = { ok: false as const, error: { code: 'internal' as const, message: 'Something went wrong' } }

/**
 * Seek events. `isLastConnection` tells, once a socket closed, whether the user
 * has no other connection left: then they leave the pool.
 */
export function registerSeekHandlers(
  socket: GameSocket,
  matchmaker: Matchmaker | null,
  isLastConnection: (userId: string) => boolean,
): void {
  let seeking = false
  const reply = (ack: unknown, run: () => Promise<Parameters<Ack>[0]>) => {
    if (typeof ack !== 'function') return
    run().then(ack as Ack, () => (ack as Ack)(failed))
  }

  socket.on('seek:start', (payload, ack) =>
    reply(ack, async () => {
      if (!matchmaker) return unavailable
      const pool = typeof payload === 'object' && payload !== null ? (payload as { pool?: unknown }).pool : undefined
      if (typeof pool !== 'string') return { ok: false, error: { code: 'bad_request', message: 'Invalid payload' } }
      const result = await matchmaker.seek(socket.data.userId, pool)
      if (result.ok) seeking = true
      return result
    }),
  )

  socket.on('seek:cancel', (_payload, ack) =>
    reply(ack, async () => {
      seeking = false
      return matchmaker ? matchmaker.cancel(socket.data.userId) : unavailable
    }),
  )

  // Leaving the pool when the connection that seeks closes: the user may keep
  // other connections open (other tabs, the presence connection of the site).
  socket.on('disconnect', () => {
    const { userId } = socket.data
    if (matchmaker && userId !== null && (seeking || isLastConnection(userId))) void matchmaker.cancel(userId).catch(() => {})
  })
}
