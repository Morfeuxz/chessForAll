import type { AddressInfo } from 'node:net'
import type { Ack, ClientToServerEvents, SeekMatchedEvent, ServerToClientEvents } from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResponse = Parameters<Ack>[0]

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

async function guest(): Promise<string> {
  const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
  const raw = response.headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c) => c.split(';')[0]).join('; ')
}

async function client(cookie?: string): Promise<Client> {
  const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: cookie ? { cookie } : {} })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const seek = (socket: Client, pool: unknown) =>
  (socket.timeout(2000).emitWithAck as (e: string, p: unknown) => Promise<AckResponse>)('seek:start', { pool })
const cancel = (socket: Client) =>
  (socket.timeout(2000).emitWithAck as (e: string, p: unknown) => Promise<AckResponse>)('seek:cancel', {})

const matched = (socket: Client) => new Promise<SeekMatchedEvent>((resolve) => socket.once('seek:matched', resolve))

async function waitFor(check: () => Promise<boolean>) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('timed out')
}

describe('seek', () => {
  it('needs a session and a known pool', async () => {
    const anonymous = await client()
    expect(await seek(anonymous, '3+2')).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    const player = await client(await guest())
    expect(await seek(player, '4+4')).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    expect(await seek(player, 42)).toMatchObject({ ok: false, error: { code: 'bad_request' } })
  })

  it('pairs two players of the same pool into a started game', async () => {
    const [cookieA, cookieB] = [await guest(), await guest()]
    const a = await client(cookieA)
    const a2 = await client(cookieA) // a second tab of the same player
    const b = await client(cookieB)

    expect(await seek(a, '3+2')).toEqual({ ok: true })
    const events = [matched(a), matched(a2), matched(b)]
    expect(await seek(b, '3+2')).toEqual({ ok: true })
    const [forA, forA2, forB] = (await Promise.all(events)) as [SeekMatchedEvent, SeekMatchedEvent, SeekMatchedEvent]
    expect(forA.pool).toBe('3+2')
    expect(forA2.gameId).toBe(forA.gameId)
    expect(forB.gameId).toBe(forA.gameId)

    const state = await app.games!.getState(forA.gameId)
    expect(state).toMatchObject({ status: 'started', timeControl: { initialSeconds: 180, incrementSeconds: 2 } })
    expect(state!.white).not.toBeNull()
    expect(state!.black).not.toBeNull()
    expect(state!.white!.id).not.toBe(state!.black!.id)
  })

  it('does not pair players of different pools, or after a cancel', async () => {
    const a = await client(await guest())
    const b = await client(await guest())
    const c = await client(await guest())
    let pairings = 0
    for (const s of [a, b, c]) s.on('seek:matched', () => pairings++)

    await seek(a, '1+0')
    await seek(b, '5+0')
    await cancel(b)
    await seek(c, '5+0')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(pairings).toBe(0)
    await cancel(a)
    await cancel(c)
  })

  it('drops a player when the seeking connection closes', async () => {
    const cookie = await guest()
    const leaving = await client(cookie)
    const otherTab = await client(cookie)
    await seek(leaving, '10+0')
    leaving.disconnect()
    // The connection that sought closed: the seek ends even with another tab
    // (or the site's presence connection) still open.
    const userId = (await app.auth!.api.getSession({ headers: new Headers({ cookie }) }))!.user.id
    await waitFor(async () => (await app.matchQueue.poolOf(userId)) === null)
    otherTab.disconnect()

    const next = await client(await guest())
    let paired = false
    next.on('seek:matched', () => (paired = true))
    await seek(next, '10+0')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(paired).toBe(false)
    await cancel(next)
  })
})
