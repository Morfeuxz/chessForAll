import {
  CHAT_HISTORY_SIZE,
  CHAT_RATE_LIMIT,
  CHAT_RATE_WINDOW_MS,
  type ChatMessage,
  censorChat,
  cleanChatText,
  type PlayerInfo,
} from '@chessforall/shared'
import { desc, eq } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import type { GameService, Result } from '../games/service.ts'
import { newGameId } from '../games/ids.ts'

export interface ChatDeps {
  db: AppDb
  games: Pick<GameService, 'getState'>
  /** Whether these two may chat (not when one blocked the other). */
  canChat?: (a: string, b: string) => Promise<boolean>
  /** Delivers a message to every connection of these users. */
  notify: (userIds: string[], message: ChatMessage) => void
  now?: () => number
}

const fail = (code: 'not_found' | 'bad_request' | 'unauthorized' | 'rate_limited', message: string) =>
  ({ ok: false, error: { code, message } }) as const

/** Chat of a game: only its two players take part; guests read but do not write. */
export class ChatService {
  readonly #deps: ChatDeps
  /** Send times of recent messages, per user and game. */
  readonly #recent = new Map<string, number[]>()

  constructor(deps: ChatDeps) {
    this.#deps = deps
  }

  async #players(gameId: string): Promise<PlayerInfo[] | null> {
    const state = await this.#deps.games.getState(gameId)
    if (!state) return null
    return [state.white, state.black].filter((p): p is PlayerInfo => p !== null)
  }

  async send(gameId: string, userId: string | null, rawText: unknown): Promise<Result> {
    const text = cleanChatText(rawText)
    if (text === null) return fail('bad_request', 'Message is empty or too long')
    const players = await this.#players(gameId)
    if (!players) return fail('not_found', 'Game not found')
    const player = players.find((p) => p.id === userId)
    if (!player) return fail('unauthorized', 'Only the players can chat')
    if (player.isGuest) return fail('unauthorized', 'Guests cannot chat; create an account')
    if (!(await this.#allowed(players))) return fail('unauthorized', 'The chat is off between these players')

    const now = (this.#deps.now ?? Date.now)()
    const key = `${player.id}:${gameId}`
    const recent = (this.#recent.get(key) ?? []).filter((t) => now - t < CHAT_RATE_WINDOW_MS)
    if (recent.length >= CHAT_RATE_LIMIT) return fail('rate_limited', 'Too many messages; wait a few seconds')
    recent.push(now)
    this.#recent.set(key, recent)
    this.#forgetOld(now)

    const message: ChatMessage = {
      id: newGameId(),
      gameId,
      userId: player.id,
      username: player.username,
      text: censorChat(text),
      at: now,
    }
    await this.#deps.db.insert(schema.chatMessages).values({
      id: message.id,
      gameId,
      userId: player.id,
      text: message.text,
      original: text,
      createdAt: new Date(now),
    })
    this.#deps.notify(
      players.map((p) => p.id),
      message,
    )
    return { ok: true, data: undefined }
  }

  async history(gameId: string, userId: string | null): Promise<Result<ChatMessage[]>> {
    const players = await this.#players(gameId)
    if (!players) return fail('not_found', 'Game not found')
    if (!players.some((p) => p.id === userId)) return fail('unauthorized', 'Only the players can read the chat')
    if (!(await this.#allowed(players))) return { ok: true, data: [] }
    const rows = await this.#deps.db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.gameId, gameId))
      .orderBy(desc(schema.chatMessages.createdAt))
      .limit(CHAT_HISTORY_SIZE)
    const names = new Map(players.map((p) => [p.id, p.username]))
    return {
      ok: true,
      data: rows.reverse().map((row) => ({
        id: row.id,
        gameId,
        userId: row.userId,
        username: names.get(row.userId) ?? '?',
        text: row.text,
        at: row.createdAt.getTime(),
      })),
    }
  }

  async #allowed(players: PlayerInfo[]): Promise<boolean> {
    const [a, b] = players
    return !a || !b || !this.#deps.canChat || this.#deps.canChat(a.id, b.id)
  }

  /** Drops rate-limit entries nobody needs any more, so the map does not grow forever. */
  #forgetOld(now: number) {
    if (this.#recent.size < 1000) return
    for (const [key, times] of this.#recent) {
      if (times.every((t) => now - t >= CHAT_RATE_WINDOW_MS)) this.#recent.delete(key)
    }
  }
}
