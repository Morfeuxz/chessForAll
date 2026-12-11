import type { Ack, ChatMessage } from '@chessforall/shared'
import type { ChatService } from '../chat/service.ts'
import type { Result } from '../games/service.ts'
import type { GameSocket } from './games.ts'

const unavailable = { ok: false as const, error: { code: 'not_found' as const, message: 'Chat is not available' } }
const bad = { ok: false as const, error: { code: 'bad_request' as const, message: 'Invalid payload' } }
const failed = { ok: false as const, error: { code: 'internal' as const, message: 'Something went wrong' } }

function gameIdOf(payload: unknown): string | null {
  const id = typeof payload === 'object' && payload !== null ? (payload as { gameId?: unknown }).gameId : undefined
  return typeof id === 'string' ? id : null
}

/** Chat events. Without a database (chat null) every request answers "not_found". */
export function registerChatHandlers(socket: GameSocket, chat: ChatService | null): void {
  const reply = <T>(ack: unknown, run: () => Promise<Result<T> | typeof bad | typeof unavailable>) => {
    if (typeof ack !== 'function') return
    const answer = ack as Ack<T>
    run().then(
      (result) => answer(result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error }),
      () => answer(failed),
    )
  }

  socket.on('chat:send', (payload, ack) =>
    reply(ack, async () => {
      if (!chat) return unavailable
      const gameId = gameIdOf(payload)
      if (gameId === null) return bad
      return chat.send(gameId, socket.data.userId, (payload as { text?: unknown }).text)
    }),
  )

  socket.on('chat:history', (payload, ack) =>
    reply<ChatMessage[]>(ack, async () => {
      if (!chat) return unavailable
      const gameId = gameIdOf(payload)
      if (gameId === null) return bad
      return chat.history(gameId, socket.data.userId)
    }),
  )
}
