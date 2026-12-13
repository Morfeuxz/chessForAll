import type { AddressInfo } from 'node:net'
import {
  type Ack,
  CHAT_RATE_LIMIT,
  type ChatMessage,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { ChatService } from './service.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResponse<T> = Parameters<Ack<T>>[0]

const testDb = await createTestDb()
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db: testDb.db })
const origin = config.corsOrigins[0]!
let baseUrl = ''
const sockets: Client[] = []

beforeAll(async () => {
  await app.http.listen({ host: '127.0.0.1', port: 0 })
  baseUrl = `http://127.0.0.1:${(app.http.server.address() as AddressInfo).port}`
})

afterAll(async () => {
  for (const s of sockets) s.disconnect()
  await app.http.close()
  await testDb.close()
})

const cookieFrom = (headers: Record<string, unknown>) => {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c: string) => c.split(';')[0]).join('; ')
}

async function member(username: string): Promise<string> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username}@example.com`, password: 'a long enough password', name: username, username },
    headers: { origin },
  })
  return cookieFrom(response.headers)
}

async function guest(): Promise<string> {
  const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
  return cookieFrom(response.headers)
}

async function client(cookie?: string): Promise<Client> {
  const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: cookie ? { cookie } : {} })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const emit = <K extends keyof ClientToServerEvents>(socket: Client, event: K, payload: Parameters<ClientToServerEvents[K]>[0]) =>
  (socket.timeout(2000).emitWithAck as (e: K, p: unknown) => Promise<AckResponse<unknown>>)(event, payload)

const next = (socket: Client) => new Promise<ChatMessage>((resolve) => socket.once('chat:message', resolve))

/** A game between two players, both joined. */
async function gameBetween(whiteCookie: string, blackCookie: string) {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/games',
    payload: { timeControl: { initialSeconds: 300, incrementSeconds: 3 }, color: 'white' },
    headers: { cookie: whiteCookie },
  })
  const gameId = response.json<{ id: string }>().id
  const white = await client(whiteCookie)
  const black = await client(blackCookie)
  expect((await emit(white, 'game:join', { gameId })).ok).toBe(true)
  expect((await emit(black, 'game:join', { gameId })).ok).toBe(true)
  return { gameId, white, black }
}

describe('game chat', () => {
  it('delivers filtered messages to both players and keeps the history', async () => {
    const { gameId, white, black } = await gameBetween(await member('chat_ana'), await member('chat_bia'))
    const received = Promise.all([next(white), next(black)])
    expect(await emit(white, 'chat:send', { gameId, text: '  boa   partida, porra  ' })).toEqual({ ok: true, data: undefined })
    const [a, b] = await received
    expect(a).toEqual(b)
    expect(a).toMatchObject({ gameId, username: 'chat_ana', text: 'boa partida, *****' })

    const history = (await emit(black, 'chat:history', { gameId })) as AckResponse<ChatMessage[]>
    expect(history.ok && history.data.map((m) => m.text)).toEqual(['boa partida, *****'])

    // The typed text is kept for moderation only.
    const [row] = await testDb.db.select().from(schema.chatMessages)
    expect(row?.original).toBe('boa partida, porra')
  })

  it('refuses spectators, empty or long messages and bad payloads', async () => {
    const { gameId, white: player } = await gameBetween(await member('chat_caio'), await member('chat_davi'))
    const spectator = await client(await member('chat_eva'))
    expect(await emit(spectator, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await emit(spectator, 'chat:history', { gameId })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await emit(player, 'chat:send', { gameId, text: '   ' })).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    expect(await emit(player, 'chat:send', { gameId, text: 'a'.repeat(201) })).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    expect(await emit(player, 'chat:send', { gameId: 'nope', text: 'oi' })).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect(await emit(player, 'chat:send', 'x' as never)).toMatchObject({ ok: false, error: { code: 'bad_request' } })
  })

  it('lets guests read but not write', async () => {
    const { gameId, white, black } = await gameBetween(await member('chat_fabi'), await guest())
    expect(await emit(black, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    const received = next(black)
    expect((await emit(white, 'chat:send', { gameId, text: 'oi' })).ok).toBe(true)
    expect((await received).text).toBe('oi')
  })

  it('is off when a player is under 18 (no private messages with minors)', async () => {
    const adult = await member('chat_gil')
    const teen = await member('chat_hugo')
    const year = new Date().getUTCFullYear()
    await app.http.inject({ method: 'PUT', url: '/api/me/age', payload: { birthYear: year - 15 }, headers: { cookie: teen } })
    await app.http.inject({ method: 'PUT', url: '/api/me/age', payload: { birthYear: 1990 }, headers: { cookie: adult } })
    const { gameId, white, black } = await gameBetween(adult, teen)
    expect(await emit(white, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await emit(black, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await emit(black, 'chat:history', { gameId })).toEqual({ ok: true, data: [] })
  })
})

describe('ChatService rate limit', () => {
  it(`allows ${CHAT_RATE_LIMIT} messages per window`, async () => {
    let now = 1_000_000
    const white = { id: 'w', username: 'w', isGuest: false }
    const black = { id: 'b', username: 'b', isGuest: false }
    const { db } = testDb
    await db.insert(schema.users).values([
      { id: 'w', name: 'w', email: 'w@example.com' },
      { id: 'b', name: 'b', email: 'b@example.com' },
    ])
    await db.insert(schema.games).values({ id: 'rate', initialSeconds: 60, incrementSeconds: 0, speed: 'bullet' })
    const chat = new ChatService({
      db,
      games: { getState: async () => ({ white, black }) as never },
      notify: () => {},
      now: () => now,
    })
    for (let i = 0; i < CHAT_RATE_LIMIT; i++) expect((await chat.send('rate', 'w', `m${i}`)).ok).toBe(true)
    expect(await chat.send('rate', 'w', 'more')).toMatchObject({ ok: false, error: { code: 'rate_limited' } })
    expect((await chat.send('rate', 'b', 'mine')).ok).toBe(true)
    now += 10_000
    expect((await chat.send('rate', 'w', 'later')).ok).toBe(true)
  })
})
