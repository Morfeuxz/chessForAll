import type { ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import type { Socket } from 'socket.io'

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>

/**
 * Game events. Placeholder until online games exist (task C1.5):
 * every request answers "not_found" so clients can already be wired to the contract.
 */
export function registerGameHandlers(socket: GameSocket): void {
  const notFound = { ok: false as const, error: { code: 'not_found' as const, message: 'Game not found' } }

  socket.on('game:join', (_payload, ack) => ack(notFound))
  socket.on('game:move', (_payload, ack) => ack(notFound))
  socket.on('game:resign', (_payload, ack) => ack(notFound))
  socket.on('game:draw-offer', (_payload, ack) => ack(notFound))
  socket.on('game:draw-decline', (_payload, ack) => ack(notFound))
  socket.on('game:abort', (_payload, ack) => ack(notFound))
}
