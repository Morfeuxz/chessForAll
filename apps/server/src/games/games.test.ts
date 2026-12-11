import type { AddressInfo } from 'node:net'
import type {
  Ack,
  ClientToServerEvents,
  GameOverEvent,
  GameState,
  MovePlayedEvent,
  ServerToClientEvents,
} from '@chessforall/shared'
import { eq } from 'drizzle-orm'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'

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

function cookieFrom(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c: string) => c.split(';')[0]).join('; ')
}

async function guest(): Promise<string> {
  const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
  return cookieFrom(response.headers)
}

async function createGame(cookie: string, color: 'white' | 'black' = 'white'): Promise<string> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/games',
    payload: { timeControl: { initialSeconds: 300, incrementSeconds: 3 }, color },
    headers: { cookie },
  })
  expect(response.statusCode).toBe(201)
  return response.json<{ id: string }>().id
}

async function client(cookie?: string): Promise<Client> {
  const socket: Client = connect(baseUrl, {
    transports: ['websocket'],
    extraHeaders: cookie ? { cookie } : {},
  })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const emit = <K extends keyof ClientToServerEvents>(socket: Client, event: K, payload: Parameters<ClientToServerEvents[K]>[0]) =>
  (socket.timeout(2000).emitWithAck as (e: K, p: unknown) => Promise<AckResponse<unknown>>)(event, payload)

function next<K extends keyof ServerToClientEvents>(socket: Client, event: K): Promise<Parameters<ServerToClientEvents[K]>[0]> {
  return new Promise((resolve) => socket.once(event, ((data: never) => resolve(data)) as never))
}

describe('POST /api/games', () => {
  it('needs a session and a valid time control', async () => {
    const anonymous = await app.http.inject({
      method: 'POST',
      url: '/api/games',
      payload: { timeControl: { initialSeconds: 300, incrementSeconds: 0 }, color: 'white' },
    })
    expect(anonymous.statusCode).toBe(401)
    const cookie = await guest()
    const bad = await app.http.inject({
      method: 'POST',
      url: '/api/games',
      payload: { timeControl: { initialSeconds: 0, incrementSeconds: 0 }, color: 'white' },
      headers: { cookie },
    })
    expect(bad.statusCode).toBe(400)
  })
})

describe('an online game by link', () => {
  let whiteCookie: string
  let blackCookie: string
  let gameId: string
  let white: Client
  let black: Client
  let spectator: Client

  it('waits for the opponent, then starts when they open the link', async () => {
    whiteCookie = await guest()
    blackCookie = await guest()
    gameId = await createGame(whiteCookie, 'white')

    white = await client(whiteCookie)
    const waiting = (await emit(white, 'game:join', { gameId })) as AckResponse<GameState>
    expect(waiting).toMatchObject({ ok: true, data: { status: 'waiting', black: null, white: { isGuest: true } } })

    const started = next(white, 'game:state')
    black = await client(blackCookie)
    const joined = (await emit(black, 'game:join', { gameId })) as AckResponse<GameState>
    expect(joined).toMatchObject({ ok: true, data: { status: 'started', clock: { running: false } } })
    expect((await started).black).not.toBeNull()

    spectator = await client()
    expect(await emit(spectator, 'game:join', { gameId })).toMatchObject({ ok: true, data: { status: 'started' } })
  })

  it('only lets the side to move play, and only legal moves', async () => {
    expect(await emit(black, 'game:move', { gameId, uci: 'e7e5', ply: 0 })).toMatchObject({
      ok: false,
      error: { code: 'not_your_turn' },
    })
    expect(await emit(spectator, 'game:move', { gameId, uci: 'e2e4', ply: 0 })).toMatchObject({
      ok: false,
      error: { code: 'unauthorized' },
    })
    expect(await emit(white, 'game:move', { gameId, uci: 'e2e5', ply: 0 })).toMatchObject({
      ok: false,
      error: { code: 'illegal_move' },
    })
  })

  it('broadcasts each move to players and spectators', async () => {
    const seen = next(spectator, 'game:move')
    expect(await emit(white, 'game:move', { gameId, uci: 'f2f3', ply: 0 })).toEqual({ ok: true })
    expect(await seen).toMatchObject<Partial<MovePlayedEvent>>({ uci: 'f2f3', san: 'f3', ply: 1 })
    expect(await emit(black, 'game:move', { gameId, uci: 'e7e5', ply: 1 })).toEqual({ ok: true })
    expect(await emit(white, 'game:move', { gameId, uci: 'g2g4', ply: 2 })).toEqual({ ok: true })
  })

  it('gives the full game to a player who reconnects', async () => {
    white.disconnect()
    white = await client(whiteCookie)
    expect(await emit(white, 'game:join', { gameId })).toMatchObject({
      ok: true,
      data: { moves: ['f2f3', 'e7e5', 'g2g4'], clock: { running: true } },
    })
  })

  it('ends on checkmate and saves the result', async () => {
    const over = next(spectator, 'game:over')
    expect(await emit(black, 'game:move', { gameId, uci: 'd8h4', ply: 3 })).toEqual({ ok: true })
    expect(await over).toEqual<GameOverEvent>({ gameId, status: 'checkmate', result: '0-1', winner: 'black' })

    await new Promise((r) => setTimeout(r, 50))
    const [row] = await testDb.db.select().from(schema.games).where(eq(schema.games.id, gameId))
    expect(row).toMatchObject({ status: 'checkmate', result: '0-1', winner: 'black', moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] })
    expect(row?.endedAt).toBeInstanceOf(Date)

    const state = await app.http.inject({ method: 'GET', url: `/api/games/${gameId}` })
    expect(state.json()).toMatchObject({ status: 'checkmate', fen: expect.stringContaining('q') })
  })
})

describe('resign, draw and abort', () => {
  async function startedGame() {
    const a = await guest()
    const b = await guest()
    const gameId = await createGame(a, 'white')
    const white = await client(a)
    const black = await client(b)
    await emit(white, 'game:join', { gameId })
    await emit(black, 'game:join', { gameId })
    return { gameId, white, black }
  }

  it('aborts before each side has moved', async () => {
    const { gameId, white, black } = await startedGame()
    await emit(white, 'game:move', { gameId, uci: 'e2e4', ply: 0 })
    const over = next(white, 'game:over')
    expect(await emit(black, 'game:abort', { gameId })).toEqual({ ok: true })
    expect(await over).toMatchObject({ status: 'aborted', result: '*' })
  })

  it('does not abort later, but resigning works', async () => {
    const { gameId, white, black } = await startedGame()
    await emit(white, 'game:move', { gameId, uci: 'e2e4', ply: 0 })
    await emit(black, 'game:move', { gameId, uci: 'e7e5', ply: 1 })
    expect(await emit(white, 'game:abort', { gameId })).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    const over = next(black, 'game:over')
    expect(await emit(white, 'game:resign', { gameId })).toEqual({ ok: true })
    expect(await over).toMatchObject({ status: 'resign', winner: 'black' })
    // The finished game goes into the opening explorer.
    await expect
      .poll(async () => (await testDb.db.select().from(schema.openingGames).where(eq(schema.openingGames.gameId, gameId))).length)
      .toBe(1)
  })

  it('draws when an offer is accepted', async () => {
    const { gameId, white, black } = await startedGame()
    const offer = next(black, 'game:draw-offer')
    expect(await emit(white, 'game:draw-offer', { gameId })).toEqual({ ok: true })
    expect(await offer).toEqual({ gameId, by: 'white' })
    const over = next(white, 'game:over')
    expect(await emit(black, 'game:draw-offer', { gameId })).toEqual({ ok: true })
    expect(await over).toMatchObject({ status: 'draw', result: '1/2-1/2', winner: null })
  })

  it('rejects bad payloads', async () => {
    const { white } = await startedGame()
    expect(await emit(white, 'game:move', { gameId: 42 } as never)).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    expect(await emit(white, 'game:join', { gameId: 'does-not-exist' })).toMatchObject({ ok: false, error: { code: 'not_found' } })
  })
})

describe('GET /api/games/:id', () => {
  it('loads a game with a hyphenated id (seed data) and 404s on bad ids', async () => {
    await testDb.db.insert(schema.games).values({
      id: 'seed-game-test',
      initialSeconds: 300,
      incrementSeconds: 3,
      speed: 'blitz',
      moves: ['e2e4'],
      status: 'resign',
      result: '1-0',
      winner: 'white',
    })
    const found = await app.http.inject({ method: 'GET', url: '/api/games/seed-game-test' })
    expect(found.statusCode).toBe(200)
    expect(found.json<GameState>()).toMatchObject({ id: 'seed-game-test', moves: ['e2e4'], status: 'resign' })
    for (const id of ['nope', 'a%20b', 'x'.repeat(40)]) {
      expect((await app.http.inject({ method: 'GET', url: `/api/games/${id}` })).statusCode).toBe(404)
    }
  })
})
