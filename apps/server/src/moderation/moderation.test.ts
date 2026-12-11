import type { AddressInfo } from 'node:net'
import {
  type Ack,
  type BlocksResponse,
  type ClientToServerEvents,
  type ChatMessage,
  type PublicProfileResponse,
  REPORTS_PER_DAY,
  type ServerToClientEvents,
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

const cookieFrom = (headers: Record<string, unknown>) => {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c: string) => c.split(';')[0]).join('; ')
}

async function member(username: string): Promise<{ cookie: string; id: string }> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username}@example.com`, password: 'a long enough password', name: username, username },
    headers: { origin },
  })
  return { cookie: cookieFrom(response.headers), id: response.json<{ user: { id: string } }>().user.id }
}

const call = (method: 'GET' | 'POST' | 'DELETE', url: string, cookie?: string, payload?: object) =>
  app.http.inject({ method, url, headers: cookie ? { cookie } : {}, ...(payload ? { payload } : {}) })

async function client(cookie: string): Promise<Client> {
  const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: { cookie } })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const emit = <K extends keyof ClientToServerEvents>(socket: Client, event: K, payload: Parameters<ClientToServerEvents[K]>[0]) =>
  (socket.timeout(2000).emitWithAck as (e: K, p: unknown) => Promise<AckResponse<unknown>>)(event, payload)

const ana = await member('m_ana')
const bia = await member('m_bia')
const caio = await member('m_caio')

async function gameBetween(white: { cookie: string }, black: { cookie: string }) {
  const response = await call('POST', '/api/games', white.cookie, {
    timeControl: { initialSeconds: 300, incrementSeconds: 0 },
    color: 'white',
  })
  const gameId = response.json<{ id: string }>().id
  const w = await client(white.cookie)
  const b = await client(black.cookie)
  await emit(w, 'game:join', { gameId })
  await emit(b, 'game:join', { gameId })
  return { gameId, w, b }
}

describe('blocking', () => {
  it('blocks, ends the friendship, shows on the profile and lists', async () => {
    await call('POST', '/api/friends/m_bia', ana.cookie)
    await call('POST', '/api/friends/m_ana', bia.cookie)
    expect((await call('POST', '/api/blocks/m_bia', ana.cookie)).json()).toEqual({ blocked: true })
    expect((await call('GET', '/api/users/m_bia', ana.cookie)).json<PublicProfileResponse>()).toMatchObject({
      blocked: true,
      friendship: 'none',
    })
    expect((await call('GET', '/api/users/m_ana', bia.cookie)).json<PublicProfileResponse>().blocked).toBe(false)
    expect((await call('GET', '/api/blocks', ana.cookie)).json<BlocksResponse>().blocked.map((b) => b.username)).toEqual(['m_bia'])
    // The blocked member cannot ask for friendship again.
    expect((await call('POST', '/api/friends/m_ana', bia.cookie)).statusCode).toBe(404)
    expect((await call('POST', '/api/blocks/m_ana', ana.cookie)).statusCode).toBe(400)
    expect((await call('GET', '/api/blocks')).statusCode).toBe(401)
  })

  it('turns the chat off between them', async () => {
    const { gameId, w, b } = await gameBetween(ana, bia)
    expect(await emit(b, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await emit(w, 'chat:send', { gameId, text: 'oi' })).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect((await emit(w, 'chat:history', { gameId })) as AckResponse<ChatMessage[]>).toEqual({ ok: true, data: [] })
  })

  it('unblocks', async () => {
    expect((await call('DELETE', '/api/blocks/m_bia', ana.cookie)).json()).toEqual({ blocked: false })
    expect((await call('GET', '/api/blocks', ana.cookie)).json<BlocksResponse>().blocked).toEqual([])
    expect((await call('POST', '/api/friends/m_ana', bia.cookie)).statusCode).toBe(200)
  })
})

describe('reports', () => {
  it('stores a report about a game, once', async () => {
    const { gameId } = await gameBetween(ana, caio)
    const body = { username: 'm_caio', reason: 'cheating', gameId, details: '  engine moves  ' }
    const first = await call('POST', '/api/reports', ana.cookie, body)
    expect(first.statusCode).toBe(201)
    const again = await call('POST', '/api/reports', ana.cookie, body)
    expect(again.json()).toEqual(first.json())
    const rows = await testDb.db.select().from(schema.reports).where(eq(schema.reports.reporterId, ana.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reportedId: caio.id, gameId, reason: 'cheating', details: 'engine moves', status: 'open' })
  })

  it('refuses bad reports', async () => {
    const { gameId } = await gameBetween(bia, caio)
    expect((await call('POST', '/api/reports', ana.cookie, { username: 'm_caio', reason: 'rude' })).statusCode).toBe(400)
    expect((await call('POST', '/api/reports', ana.cookie, { username: 'm_ana', reason: 'spam' })).statusCode).toBe(400)
    expect((await call('POST', '/api/reports', ana.cookie, { username: 'nobody', reason: 'spam' })).statusCode).toBe(404)
    // m_ana did not play that game.
    expect((await call('POST', '/api/reports', caio.cookie, { username: 'm_ana', reason: 'abuse', gameId })).statusCode).toBe(400)
    expect((await call('POST', '/api/reports', ana.cookie, { username: 'm_caio', reason: 'spam', details: 'x'.repeat(501) })).statusCode).toBe(400)
    expect((await call('POST', '/api/reports', undefined, { username: 'm_caio', reason: 'spam' })).statusCode).toBe(401)
  })

  it(`allows ${REPORTS_PER_DAY} reports a day`, async () => {
    const reasons = ['abuse', 'spam', 'other'] as const
    const targets = [ana, bia]
    const reporter = await member('m_davi')
    let sent = 0
    for (const target of targets) {
      for (const reason of reasons) {
        const { gameId } = await gameBetween(target, reporter)
        for (const withGame of [true, false]) {
          if (sent >= REPORTS_PER_DAY) break
          const username = target === ana ? 'm_ana' : 'm_bia'
          const response = await call('POST', '/api/reports', reporter.cookie, {
            username,
            reason,
            ...(withGame ? { gameId } : {}),
          })
          if (response.statusCode === 201) sent++
        }
      }
    }
    expect(sent).toBe(REPORTS_PER_DAY)
    const over = await call('POST', '/api/reports', reporter.cookie, { username: 'm_caio', reason: 'other' })
    expect(over.statusCode).toBe(429)
  })
})
