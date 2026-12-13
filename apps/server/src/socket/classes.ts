import type { Ack } from '@chessforall/shared'
import type { ClassResult, ClassroomService } from '../classes/service.ts'
import type { GameSocket } from './games.ts'

export const classRoom = (classId: string) => `class:${classId}`

const unavailable = { ok: false as const, error: { code: 'not_found' as const, message: 'Classes are not available' } }
const failed = { ok: false as const, error: { code: 'internal' as const, message: 'Something went wrong' } }

const field = (payload: unknown, name: string): unknown =>
  typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>)[name] : undefined

/** Class room events. Without a database (classes null) every request answers "not_found". */
export function registerClassHandlers(socket: GameSocket, classes: ClassroomService | null): void {
  /** Classes this connection is in, to leave them when it closes. */
  const joined = new Set<string>()

  const reply = <T>(ack: unknown, run: (service: ClassroomService, classId: string) => Promise<ClassResult<T>>, payload: unknown) => {
    if (typeof ack !== 'function') return
    const answer = ack as Ack<T>
    const classId = field(payload, 'classId')
    if (!classes) return answer(unavailable)
    if (typeof classId !== 'string') return answer({ ok: false, error: { code: 'bad_request', message: 'Invalid payload' } })
    run(classes, classId).then(
      (result) => answer(result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error }),
      () => answer(failed),
    )
  }
  const user = () => socket.data.userId

  socket.on('class:join', (payload, ack) =>
    reply(
      ack,
      async (service, classId) => {
        const result = await service.join(classId, user(), socket.id)
        if (result.ok) {
          joined.add(classId)
          await socket.join(classRoom(classId))
        }
        return result
      },
      payload,
    ),
  )
  socket.on('class:leave', (payload, ack) =>
    reply(
      ack,
      async (service, classId) => {
        joined.delete(classId)
        await socket.leave(classRoom(classId))
        return service.leave(classId, user(), socket.id)
      },
      payload,
    ),
  )
  socket.on('class:move', (p, ack) => reply(ack, (s, id) => s.move(id, user(), field(p, 'uci')), p))
  socket.on('class:position', (p, ack) => reply(ack, (s, id) => s.position(id, user(), field(p, 'fen')), p))
  socket.on('class:arrows', (p, ack) => reply(ack, (s, id) => s.arrows(id, user(), field(p, 'arrows')), p))
  socket.on('class:turn', (p, ack) => reply(ack, (s, id) => s.turn(id, user(), field(p, 'username')), p))
  socket.on('class:chat', (p, ack) => reply(ack, (s, id) => s.chat(id, user(), field(p, 'text')), p))
  socket.on('class:kick', (p, ack) => reply(ack, (s, id) => s.kick(id, user(), field(p, 'username')), p))
  socket.on('class:end', (p, ack) => reply(ack, (s, id) => s.end(id, user()), p))
  socket.on('class:media', (p, ack) => reply(ack, (s, id) => s.media(id, user()), p))

  socket.on('disconnect', () => {
    if (!classes) return
    for (const classId of joined) void classes.leave(classId, user(), socket.id).catch(() => undefined)
    joined.clear()
  })
}
