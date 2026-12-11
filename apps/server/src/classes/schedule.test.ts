import type { AddressInfo } from 'node:net'
import type { Ack, ClassesResponse, ClassReviewsResponse, ClientToServerEvents, PublicProfileResponse, ServerToClientEvents } from '@chessforall/shared'
import { eq } from 'drizzle-orm'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { decide } from '../teachers/store.ts'
import { createTestDb } from '../test/db.ts'
import { findMember } from '../users/profile.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResponse<T> = Parameters<Ack<T>>[0]

const testDb = await createTestDb()
const { db } = testDb
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db })
const origin = config.corsOrigins[0]!
let baseUrl = ''
const sockets: Client[] = []
const thisYear = new Date().getUTCFullYear()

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

async function member(username: string, birthYear: number | null = 1990): Promise<string> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username}@example.com`, password: 'a long enough password', name: username, username },
    headers: { origin },
  })
  const cookie = cookieFrom(response.headers)
  if (birthYear !== null) await app.http.inject({ method: 'PUT', url: '/api/me/age', payload: { birthYear }, headers: { cookie } })
  return cookie
}

async function teacher(username: string): Promise<string> {
  const cookie = await member(username)
  await app.http.inject({
    method: 'POST',
    url: '/api/teachers/application',
    payload: { bio: 'Professor de xadrez há muitos anos, gosto de ensinar.', languages: ['pt'] },
    headers: { cookie },
  })
  await decide(db, (await findMember(db, username))!.id, 'approved')
  return cookie
}

async function client(cookie?: string): Promise<Client> {
  const socket: Client = connect(baseUrl, { transports: ['websocket'], extraHeaders: cookie ? { cookie } : {} })
  sockets.push(socket)
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()))
  return socket
}

const emit = <K extends keyof ClientToServerEvents>(socket: Client, event: K, payload: Parameters<ClientToServerEvents[K]>[0]) =>
  (socket.timeout(2000).emitWithAck as (e: K, p: unknown) => Promise<AckResponse<unknown>>)(event, payload)

const createClass = async (cookie: string, body: object) =>
  app.http.inject({ method: 'POST', url: '/api/classes', payload: body, headers: { cookie } })


describe('scheduled classes, hours and reviews', async () => {
  const profCookie = await teacher('agenda')
  const teenCookie = await member('agendateen', thisYear - 14)
  const adultCookie = await member('agendaadulto')
  const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString()

  it('validates the schedule', async () => {
    expect((await createClass(profCookie, { title: 'Futuro', visibility: 'open', startsAt: '2001-01-01T00:00:00Z' })).statusCode).toBe(400)
    expect((await createClass(profCookie, { title: 'Futuro', visibility: 'open', startsAt: 'amanhã' })).statusCode).toBe(400)
    expect((await createClass(profCookie, { title: 'Futuro', visibility: 'open', startsAt: inOneHour, durationMinutes: 5 })).statusCode).toBe(400)
  })

  it('goes from scheduled to live to reviewed, adding hours to the teacher', async () => {
    const created = await createClass(profCookie, { title: 'Aberturas', visibility: 'open', startsAt: inOneHour, durationMinutes: 45 })
    expect(created.statusCode).toBe(201)
    const { id: classId } = created.json<{ id: string }>()

    const signUp = (cookie: string, method: 'POST' | 'DELETE' = 'POST') =>
      app.http.inject({ method, url: `/api/classes/${classId}/signup`, headers: { cookie } })
    expect((await signUp(teenCookie)).statusCode).toBe(204)
    expect((await signUp(adultCookie)).statusCode).toBe(204)
    expect((await signUp(await member('agendakid', thisYear - 9))).json()).toMatchObject({ error: { code: 'too_young' } })
    expect((await signUp(adultCookie, 'DELETE')).statusCode).toBe(204)

    const listed = await app.http.inject({ method: 'GET', url: '/api/classes', headers: { cookie: teenCookie } })
    expect(listed.json<ClassesResponse>().classes.find((c) => c.id === classId)).toMatchObject({
      status: 'scheduled',
      startsAt: inOneHour,
      durationMinutes: 45,
      signups: 1,
      signedUp: true,
    })

    const teen = await client(teenCookie)
    expect(await emit(teen, 'class:join', { classId })).toMatchObject({ error: { code: 'not_started' } })
    expect((await app.http.inject({ method: 'POST', url: `/api/classes/${classId}/start`, headers: { cookie: teenCookie } })).statusCode).toBe(403)
    expect((await app.http.inject({ method: 'POST', url: `/api/classes/${classId}/start`, headers: { cookie: profCookie } })).statusCode).toBe(204)

    const prof = await client(profCookie)
    expect(await emit(prof, 'class:join', { classId })).toMatchObject({ ok: true })
    expect(await emit(teen, 'class:join', { classId })).toMatchObject({ ok: true })

    const review = (cookie: string, body: object) =>
      app.http.inject({ method: 'POST', url: `/api/classes/${classId}/review`, payload: body, headers: { cookie } })
    expect((await review(teenCookie, { rating: 5 })).statusCode).toBe(400) // still live

    // An hour of class, then the end.
    await db.update(schema.classes).set({ startedAt: new Date(Date.now() - 60 * 60 * 1000) }).where(eq(schema.classes.id, classId))
    expect(await emit(prof, 'class:end', { classId })).toEqual({ ok: true })

    expect((await review(teenCookie, { rating: 6 })).statusCode).toBe(400)
    expect((await review(adultCookie, { rating: 4 })).statusCode).toBe(403) // was not in the room
    expect((await review(profCookie, { rating: 5 })).statusCode).toBe(403)
    expect((await review(teenCookie, { rating: 5, comment: 'Aula muito boa, porra!' })).statusCode).toBe(204)

    const profile = await app.http.inject({ method: 'GET', url: '/api/users/agenda' })
    expect(profile.json<PublicProfileResponse>().teacher?.stats).toEqual({ classes: 1, hours: 1, rating: 5, reviews: 1 })
    const reviews = await app.http.inject({ method: 'GET', url: '/api/teachers/agenda/reviews' })
    expect(reviews.json<ClassReviewsResponse>().reviews).toEqual([
      expect.objectContaining({ rating: 5, classTitle: 'Aberturas', comment: expect.not.stringContaining('porra') }),
    ])
  })
})
