import type { AddressInfo } from 'node:net'
import type {
  ChallengeEvent,
  ClientToServerEvents,
  FriendsResponse,
  PublicProfileResponse,
  ServerToClientEvents,
} from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>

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

const ana = await member('f_ana')
const bia = await member('f_bia')
const caio = await member('f_caio')

describe('friends', () => {
  it('needs an account', async () => {
    expect((await call('GET', '/api/friends')).statusCode).toBe(401)
    const guest = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
    expect((await call('POST', '/api/friends/f_ana', cookieFrom(guest.headers))).statusCode).toBe(401)
  })

  it('asks, shows the request on both sides and accepts', async () => {
    expect((await call('POST', '/api/friends/f_bia', ana.cookie)).json()).toEqual({ status: 'outgoing' })
    expect((await call('POST', '/api/friends/f_bia', ana.cookie)).json()).toEqual({ status: 'outgoing' })

    const anaList = (await call('GET', '/api/friends', ana.cookie)).json<FriendsResponse>()
    expect(anaList.outgoing.map((r) => r.username)).toEqual(['f_bia'])
    const biaList = (await call('GET', '/api/friends', bia.cookie)).json<FriendsResponse>()
    expect(biaList.incoming.map((r) => r.username)).toEqual(['f_ana'])

    const profile = (await call('GET', '/api/users/f_ana', bia.cookie)).json<PublicProfileResponse>()
    expect(profile.friendship).toBe('incoming')
    expect((await call('GET', '/api/users/f_ana')).json<PublicProfileResponse>().friendship).toBeNull()
    expect((await call('GET', '/api/users/f_ana', ana.cookie)).json<PublicProfileResponse>().friendship).toBeNull()

    // Asking back accepts.
    expect((await call('POST', '/api/friends/f_ana', bia.cookie)).json()).toEqual({ status: 'friends' })
    const after = (await call('GET', '/api/friends', ana.cookie)).json<FriendsResponse>()
    expect(after).toMatchObject({ incoming: [], outgoing: [], friends: [{ id: bia.id, username: 'f_bia', online: false }] })
  })

  it('refuses oneself and unknown names', async () => {
    expect((await call('POST', '/api/friends/f_ana', ana.cookie)).statusCode).toBe(400)
    expect((await call('POST', '/api/friends/nobody', ana.cookie)).statusCode).toBe(404)
  })

  it('shows who is online', async () => {
    const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: { cookie: bia.cookie } })
    sockets.push(socket)
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
    const list = (await call('GET', '/api/friends', ana.cookie)).json<FriendsResponse>()
    expect(list.friends[0]?.online).toBe(true)
  })

  it('challenges friends only, and tells the friend', async () => {
    const socket = sockets[0]!
    const received = new Promise<ChallengeEvent>((resolve) => socket.once('friend:challenge', resolve))
    const body = { timeControl: { initialSeconds: 300, incrementSeconds: 0 }, color: 'white' }
    const response = await call('POST', '/api/friends/f_bia/challenge', ana.cookie, body)
    expect(response.statusCode).toBe(201)
    const event = await received
    expect(event).toEqual({ gameId: response.json<{ id: string }>().id, from: { id: ana.id, username: 'f_ana' }, timeControl: body.timeControl })

    expect((await call('POST', '/api/friends/f_caio/challenge', ana.cookie, body)).statusCode).toBe(403)
    expect((await call('POST', '/api/friends/f_bia/challenge', ana.cookie, { ...body, color: 'green' })).statusCode).toBe(400)
  })

  it('removes a friend, cancels and declines requests', async () => {
    expect((await call('DELETE', '/api/friends/f_bia', ana.cookie)).json()).toEqual({ status: 'none' })
    expect((await call('GET', '/api/friends', bia.cookie)).json<FriendsResponse>().friends).toEqual([])

    await call('POST', '/api/friends/f_ana', caio.cookie)
    await call('DELETE', '/api/friends/f_caio', ana.cookie) // declines
    expect((await call('GET', '/api/friends', caio.cookie)).json<FriendsResponse>().outgoing).toEqual([])
  })
})
