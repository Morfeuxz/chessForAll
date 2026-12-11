import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import type { Socket } from 'socket.io'
import type { GameService, Result } from '../games/service.ts'

export interface SocketData {
  /** Signed-in user (or guest) of this connection; null when anonymous. */
  userId: string | null
}

export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>

export const gameRoom = (gameId: string) => `game:${gameId}`

const notFound = { ok: false as const, error: { code: 'not_found' as const, message: 'Game not found' } }

function isGameId(payload: unknown): payload is { gameId: string } {
  return typeof payload === 'object' && payload !== null && typeof (payload as { gameId?: unknown }).gameId === 'string'
}

/** Turns a service call into an ack, guarding against bad payloads and crashes. */
function answer<T>(ack: unknown, run: () => Promise<Result<T>>): void {
  if (typeof ack !== 'function') return
  const reply = ack as Ack<T>
  run().then(
    (result) => reply(result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error }),
    () => reply({ ok: false, error: { code: 'internal', message: 'Something went wrong' } }),
  )
}

/** Game events. Without a database (service null) every request answers "not_found". */
export function registerGameHandlers(socket: GameSocket, service: GameService | null): void {
  if (!service) {
    for (const event of ['game:join', 'game:move', 'game:resign', 'game:draw-offer', 'game:draw-decline', 'game:abort'] as const) {
      socket.on(event, (_payload: unknown, ack: unknown) => {
        if (typeof ack === 'function') (ack as Ack)(notFound)
      })
    }
    return
  }

  const userId = () => socket.data.userId
  const bad = { ok: false as const, error: { code: 'bad_request' as const, message: 'Invalid payload' } }

  socket.on('game:join', (payload, ack) =>
    answer(ack, async () => {
      if (!isGameId(payload)) return bad
      const result = await service.join(payload.gameId, userId())
      if (result.ok) await socket.join(gameRoom(payload.gameId))
      return result
    }),
  )

  socket.on('game:move', (payload, ack) =>
    answer(ack, async () => {
      if (!isGameId(payload) || typeof payload.uci !== 'string' || !Number.isInteger(payload.ply)) return bad
      return service.move(payload.gameId, userId(), payload.uci, payload.ply)
    }),
  )

  socket.on('game:resign', (payload, ack) =>
    answer(ack, async () => (isGameId(payload) ? service.resign(payload.gameId, userId()) : bad)),
  )
  socket.on('game:draw-offer', (payload, ack) =>
    answer(ack, async () => (isGameId(payload) ? service.offerDraw(payload.gameId, userId()) : bad)),
  )
  socket.on('game:draw-decline', (payload, ack) =>
    answer(ack, async () => (isGameId(payload) ? service.declineDraw(payload.gameId, userId()) : bad)),
  )
  socket.on('game:abort', (payload, ack) =>
    answer(ack, async () => (isGameId(payload) ? service.abort(payload.gameId, userId()) : bad)),
  )
}
