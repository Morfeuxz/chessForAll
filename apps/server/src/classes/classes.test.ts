import type { AddressInfo } from 'node:net'
import type { Ack, ClassesResponse, ClassroomState, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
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

const stateAfter = (socket: Client) => new Promise<ClassroomState>((resolve) => socket.once('class:state', resolve))

describe('creating classes', () => {
  it('is for approved teachers only, with a title and a visibility', async () => {
    const plain = await member('naoprof')
    expect((await createClass(plain, { title: 'Finais', visibility: 'open' })).statusCode).toBe(403)
    expect((await app.http.inject({ method: 'POST', url: '/api/classes', payload: {} })).statusCode).toBe(401)
    const prof = await teacher('profa')
    expect((await createClass(prof, { title: 'x', visibility: 'open' })).statusCode).toBe(400)
    expect((await createClass(prof, { title: 'Finais', visibility: 'secret' })).statusCode).toBe(400)
    expect((await createClass(prof, { title: 'Finais', visibility: 'closed', invited: ['ninguem'] })).statusCode).toBe(404)
    const created = await createClass(prof, { title: 'Finais de torre', visibility: 'open' })
    expect(created.statusCode).toBe(201)
    const list = await app.http.inject({ method: 'GET', url: '/api/classes' })
    expect(list.json<ClassesResponse>().classes).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.json<{ id: string }>().id, title: 'Finais de torre', teacher: 'profa', visibility: 'open' }),
    ]))
  })
})

describe('an open class', async () => {
  const profCookie = await teacher('mestre')
  const { id: classId } = (await createClass(profCookie, { title: 'Táticas', visibility: 'open' })).json<{ id: string }>()
  const adultCookie = await member('adulto')
  const teenCookie = await member('teen', thisYear - 15)

  it('follows the age rules at the door', async () => {
    const guestRes = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
    expect(await emit(await client(cookieFrom(guestRes.headers)), 'class:join', { classId })).toMatchObject({ error: { code: 'unauthorized' } })
    expect(await emit(await client(await member('semidade', null)), 'class:join', { classId })).toMatchObject({ error: { code: 'needs_birth_year' } })
    expect(await emit(await client(await member('crianca', thisYear - 10)), 'class:join', { classId })).toMatchObject({ error: { code: 'too_young' } })
    expect(await emit(await client(teenCookie), 'class:join', { classId })).toMatchObject({ ok: true })
    expect(await emit(await client(), 'class:join', { classId: 'nope' })).toMatchObject({ error: { code: 'unauthorized' } })
  })

  it('lets the teacher lead the board and pass the turn', async () => {
    const prof = await client(profCookie)
    const student = await client(adultCookie)
    const joined = await emit(prof, 'class:join', { classId })
    expect(joined).toMatchObject({ ok: true, data: { info: { teacher: 'mestre' } } })
    expect(await emit(student, 'class:join', { classId })).toMatchObject({ ok: true })
    expect(await emit(student, 'class:media', { classId })).toMatchObject({ error: { code: 'media_unavailable' } })

    const moved = stateAfter(student)
    expect(await emit(prof, 'class:move', { classId, uci: 'e2e4' })).toEqual({ ok: true })
    expect((await moved).lastMove).toEqual({ from: 'e2', to: 'e4' })
    expect(await emit(student, 'class:move', { classId, uci: 'e7e5' })).toMatchObject({ error: { code: 'not_your_turn' } })
    expect(await emit(student, 'class:position', { classId, fen: '8/8/8/8/8/8/8/K6k w - - 0 1' })).toMatchObject({
      error: { code: 'forbidden' },
    })

    expect(await emit(prof, 'class:turn', { classId, username: 'adulto' })).toEqual({ ok: true })
    expect(await emit(student, 'class:move', { classId, uci: 'e7e5' })).toEqual({ ok: true })
    expect(await emit(student, 'class:move', { classId, uci: 'a2a5' })).toMatchObject({ error: { code: 'illegal_move' } })

    const arrows = stateAfter(student)
    expect(await emit(prof, 'class:arrows', { classId, arrows: [['g1', 'f3']] })).toEqual({ ok: true })
    expect((await arrows).arrows).toEqual([['g1', 'f3']])
    expect(await emit(prof, 'class:arrows', { classId, arrows: [['g1', 'z9']] })).toMatchObject({ error: { code: 'bad_request' } })

    const position = stateAfter(student)
    expect(await emit(prof, 'class:position', { classId, fen: '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1' })).toEqual({ ok: true })
    expect((await position).fen).toBe('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1')
  })

  it('filters the chat and keeps the original for moderation', async () => {
    const student = await client(adultCookie)
    await emit(student, 'class:join', { classId })
    const state = stateAfter(student)
    expect(await emit(student, 'class:chat', { classId, text: 'que porra de lance' })).toEqual({ ok: true })
    const last = (await state).chat.at(-1)
    expect(last).toMatchObject({ username: 'adulto', teacher: false })
    expect(last?.text).not.toContain('porra')
    const logged = await db.select().from(schema.classEvents).where(eq(schema.classEvents.kind, 'chat'))
    expect(logged.some((e) => (e.data as { original: string }).original === 'que porra de lance')).toBe(true)
  })

  it('removes a student for good and accepts reports about the class', async () => {
    const prof = await client(profCookie)
    await emit(prof, 'class:join', { classId })
    const teen = await client(teenCookie)
    await emit(teen, 'class:join', { classId })
    const closed = new Promise((resolve) => teen.once('class:closed', resolve))
    expect(await emit(prof, 'class:kick', { classId, username: 'teen' })).toEqual({ ok: true })
    expect(await closed).toEqual({ classId, reason: 'removed' })
    expect(await emit(await client(teenCookie), 'class:join', { classId })).toMatchObject({ error: { code: 'removed' } })

    const report = await app.http.inject({
      method: 'POST',
      url: '/api/reports',
      payload: { username: 'mestre', reason: 'other', classId, details: 'teste' },
      headers: { cookie: teenCookie },
    })
    expect(report.statusCode).toBe(201)
    const [saved] = await db.select().from(schema.reports).where(eq(schema.reports.classId, classId))
    expect(saved).toBeDefined()
    const wrong = await app.http.inject({
      method: 'POST',
      url: '/api/reports',
      payload: { username: 'naoprof', reason: 'other', classId },
      headers: { cookie: teenCookie },
    })
    expect(wrong.statusCode).toBe(400)
  })

  it('ends for everyone', async () => {
    const prof = await client(profCookie)
    await emit(prof, 'class:join', { classId })
    const student = await client(adultCookie)
    await emit(student, 'class:join', { classId })
    expect(await emit(student, 'class:end', { classId })).toMatchObject({ error: { code: 'forbidden' } })
    const closed = new Promise((resolve) => student.once('class:closed', resolve))
    expect(await emit(prof, 'class:end', { classId })).toEqual({ ok: true })
    expect(await closed).toEqual({ classId, reason: 'ended' })
    expect(await emit(student, 'class:join', { classId })).toMatchObject({ error: { code: 'not_found' } })
  })
})

describe('a closed class', async () => {
  const profCookie = await teacher('fechado')
  const invitedAdult = await member('convidado')
  const invitedTeen = await member('convidadoteen', thisYear - 16)
  const { id: classId } = (
    await createClass(profCookie, { title: 'Aula particular', visibility: 'closed', invited: ['convidado', 'convidadoteen'] })
  ).json<{ id: string }>()

  it('takes invited adults only, and is listed only for them', async () => {
    expect(await emit(await client(invitedAdult), 'class:join', { classId })).toMatchObject({ ok: true })
    expect(await emit(await client(invitedTeen), 'class:join', { classId })).toMatchObject({ error: { code: 'open_only' } })
    expect(await emit(await client(await member('intruso')), 'class:join', { classId })).toMatchObject({ error: { code: 'not_invited' } })
    const forVisitor = await app.http.inject({ method: 'GET', url: '/api/classes' })
    expect(forVisitor.json<ClassesResponse>().classes.map((c) => c.id)).not.toContain(classId)
    const forInvited = await app.http.inject({ method: 'GET', url: '/api/classes', headers: { cookie: invitedAdult } })
    expect(forInvited.json<ClassesResponse>().classes.map((c) => c.id)).toContain(classId)
  })
})
