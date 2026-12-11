import type { AddressInfo } from 'node:net'
import type {
  Ack,
  ClientToServerEvents,
  GameState,
  RatingsResponse,
  SeekMatchedEvent,
  ServerToClientEvents,
} from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResponse<T = undefined> = Parameters<Ack<T>>[0]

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

function cookieOf(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c: string) => c.split(';')[0]).join('; ')
}

let counter = 0
async function member(): Promise<string> {
  counter++
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `p${counter}@example.com`, password: 'a long enough password', name: `P${counter}`, username: `player${counter}` },
    headers: { origin },
  })
  expect(response.statusCode).toBe(200)
  return cookieOf(response.headers)
}

async function guest(): Promise<string> {
  const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
  return cookieOf(response.headers)
}

async function client(cookie: string): Promise<Client> {
  const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: { cookie } })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const emit = <T = undefined>(socket: Client, event: string, payload: unknown) =>
  (socket.timeout(2000).emitWithAck as (e: string, p: unknown) => Promise<AckResponse<T>>)(event, payload)

/** Pairs two players in 3+2 and answers each one's socket by color. */
async function pair(cookieA: string, cookieB: string) {
  const a = await client(cookieA)
  const b = await client(cookieB)
  const matched = new Promise<SeekMatchedEvent>((resolve) => a.once('seek:matched', resolve))
  await emit(a, 'seek:start', { pool: '3+2' })
  await emit(b, 'seek:start', { pool: '3+2' })
  const { gameId } = await matched
  const joined = await emit<GameState>(a, 'game:join', { gameId })
  await emit(b, 'game:join', { gameId })
  if (!joined.ok) throw new Error('join failed')
  const aId = (await app.auth!.api.getSession({ headers: new Headers({ cookie: cookieA }) }))!.user.id
  const aIsWhite = joined.data.white!.id === aId
  return { gameId, state: joined.data, white: aIsWhite ? a : b, black: aIsWhite ? b : a, whiteCookie: aIsWhite ? cookieA : cookieB }
}

/** Fool's mate: black wins. */
async function foolsMate(gameId: string, white: Client, black: Client) {
  const moves: [Client, string][] = [
    [white, 'f2f3'],
    [black, 'e7e5'],
    [white, 'g2g4'],
    [black, 'd8h4'],
  ]
  for (const [ply, [socket, uci]] of moves.entries()) {
    expect(await emit(socket, 'game:move', { gameId, uci, ply })).toEqual({ ok: true })
  }
}

async function ratingsOf(cookie: string): Promise<RatingsResponse> {
  const response = await app.http.inject({ method: 'GET', url: '/api/me/ratings', headers: { cookie } })
  expect(response.statusCode).toBe(200)
  return response.json<RatingsResponse>()
}

describe('ratings', () => {
  it('GET /api/me/ratings needs a session and starts empty', async () => {
    expect((await app.http.inject({ method: 'GET', url: '/api/me/ratings' })).statusCode).toBe(401)
    expect(await ratingsOf(await member())).toEqual({ ratings: [], puzzle: null })
  })

  it('a paired game between members is rated and updates both ratings', async () => {
    const { gameId, state, white, black, whiteCookie } = await pair(await member(), await member())
    expect(state.rated).toBe(true)
    expect(state.white!.rating).toBe(1500)
    expect(state.white!.provisional).toBe(true)

    const rated = new Promise<GameState>((resolve) =>
      white.on('game:state', (s) => {
        if (s.ratingDiff) resolve(s)
      }),
    )
    await foolsMate(gameId, white, black)
    const final = await rated
    expect(final.status).toBe('checkmate')
    expect(final.ratingDiff!.black).toBeGreaterThan(0)
    expect(final.ratingDiff!.white).toBe(-final.ratingDiff!.black)
    // Ratings shown are the ones from before the game.
    expect(final.white!.rating).toBe(1500)

    const [whiteRating] = (await ratingsOf(whiteCookie)).ratings
    expect(whiteRating).toMatchObject({ speed: 'blitz', games: 1, provisional: true })
    expect(whiteRating!.rating).toBe(1500 + final.ratingDiff!.white)

    // Reloaded from the database once the game is over.
    const reloaded = await app.http.inject({ method: 'GET', url: `/api/games/${gameId}` })
    expect(reloaded.json<GameState>().ratingDiff).toEqual(final.ratingDiff)
  })

  it('a game with a guest is not rated', async () => {
    const { gameId, state, white, black, whiteCookie } = await pair(await member(), await guest())
    expect(state.rated).toBe(false)
    const over = new Promise((resolve) => white.once('game:over', resolve))
    await foolsMate(gameId, white, black)
    await over
    await new Promise((resolve) => setTimeout(resolve, 100))
    const after = await app.http.inject({ method: 'GET', url: `/api/games/${gameId}` })
    expect(after.json<GameState>().ratingDiff).toBeNull()
    if (state.white!.isGuest === false) expect((await ratingsOf(whiteCookie)).ratings).toEqual([])
  })
})
