import type { AddressInfo } from 'node:net'
import type { Ack, ClassMediaAccess, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TokenVerifier } from 'livekit-server-sdk'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { decide } from '../teachers/store.ts'
import { createTestDb } from '../test/db.ts'
import { findMember } from '../users/profile.ts'
import { liveKitGateway, type MediaGateway, type MediaRights } from './media.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResponse<T> = Parameters<Ack<T>>[0]

const testDb = await createTestDb()
const { db } = testDb
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
/** Records what the class asked LiveKit to do. */
const calls: string[] = []
const fakeMedia: MediaGateway = {
  publicUrl: 'wss://aulas.example',
  token: async (room, identity, _name, rights) => `${room}|${identity}|${rights.camera}|${rights.speak}`,
  setRights: async (room, identity, rights) => void calls.push(`rights ${room} ${identity} speak=${rights.speak} camera=${rights.camera}`),
  remove: async (room, identity) => void calls.push(`remove ${room} ${identity}`),
  close: async (room) => void calls.push(`close ${room}`),
}
const app = await buildApp(config, { db, media: fakeMedia })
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



const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

describe('class voice and video', async () => {
  const profCookie = await teacher('vozprof')
  const { id: classId } = (await createClass(profCookie, { title: 'Aula com voz', visibility: 'open' })).json<{ id: string }>()
  const room = `class-${classId}`
  const teenCookie = await member('vozteen', thisYear - 15)
  const outsiderCookie = await member('vozfora')

  it('gives a token only to people in the room, with the right permissions', async () => {
    const prof = await client(profCookie)
    const teen = await client(teenCookie)
    await emit(prof, 'class:join', { classId })
    expect(await emit(teen, 'class:media', { classId })).toMatchObject({ error: { code: 'unauthorized' } })
    await emit(teen, 'class:join', { classId })
    expect(await emit(await client(outsiderCookie), 'class:media', { classId })).toMatchObject({ error: { code: 'unauthorized' } })

    const teacherAccess = (await emit(prof, 'class:media', { classId })) as { ok: true; data: ClassMediaAccess }
    expect(teacherAccess.data).toEqual({ url: 'wss://aulas.example', token: `${room}|vozprof|true|true`, canCamera: true, canSpeak: true })
    const studentAccess = (await emit(teen, 'class:media', { classId })) as { ok: true; data: ClassMediaAccess }
    expect(studentAccess.data).toMatchObject({ token: `${room}|vozteen|false|false`, canCamera: false, canSpeak: false })
  })

  it('keeps students of an open class (minors allowed) silent, even with the turn', async () => {
    const prof = await client(profCookie)
    const teen = await client(teenCookie)
    await emit(prof, 'class:join', { classId })
    await emit(teen, 'class:join', { classId })
    calls.length = 0
    await emit(prof, 'class:turn', { classId, username: 'vozteen' })
    await settle()
    expect(calls).toEqual([])
    expect(await emit(teen, 'class:media', { classId })).toMatchObject({ data: { canSpeak: false, canCamera: false } })
    await emit(prof, 'class:kick', { classId, username: 'vozteen' })
    await settle()
    expect(calls.at(-1)).toBe(`remove ${room} vozteen`)
    await emit(prof, 'class:end', { classId })
    await settle()
    expect(calls.at(-1)).toBe(`close ${room}`)
  })
})

describe('closed class voice', async () => {
  const profCookie = await teacher('vozprof2')
  const adultCookie = await member('vozadulto')
  const { id: classId } = (await createClass(profCookie, { title: 'Turma fechada', visibility: 'closed', invited: ['vozadulto'] })).json<{ id: string }>()
  const room = `class-${classId}`

  it('lets the adult student with the turn speak, never show the camera', async () => {
    const prof = await client(profCookie)
    const adult = await client(adultCookie)
    await emit(prof, 'class:join', { classId })
    await emit(adult, 'class:join', { classId })
    calls.length = 0
    await emit(prof, 'class:turn', { classId, username: 'vozadulto' })
    await settle()
    expect(calls).toEqual([`rights ${room} vozadulto speak=true camera=false`])
    expect(await emit(adult, 'class:media', { classId })).toMatchObject({ data: { canSpeak: true, canCamera: false } })
    await emit(prof, 'class:turn', { classId, username: null })
    await settle()
    expect(calls.at(-1)).toBe(`rights ${room} vozadulto speak=false camera=false`)
  })
})

describe('liveKitGateway', () => {
  it('signs tokens that let students only listen or speak, never publish video or data', async () => {
    const gateway = liveKitGateway({ url: 'http://127.0.0.1:7880', publicUrl: '', apiKey: 'devkey', apiSecret: 'a-test-secret-with-32-characters!!' })
    const verifier = new TokenVerifier('devkey', 'a-test-secret-with-32-characters!!')
    const check = async (rights: MediaRights) => (await verifier.verify(await gateway.token('class-x', 'ana', 'ana', rights))).video
    expect(await check({ camera: false, speak: false })).toMatchObject({ room: 'class-x', roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: false })
    expect(await check({ camera: false, speak: true })).toMatchObject({ canPublish: true, canPublishSources: ['microphone'] })
    expect((await check({ camera: true, speak: true }))?.canPublishSources).toEqual(['microphone', 'camera'])
  })
})
