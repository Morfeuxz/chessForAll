import type { MeResponse } from '@chessforall/shared'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import * as schema from './db/schema.ts'
import { createTestDb } from './test/db.ts'

const testDb = await createTestDb()
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db: testDb.db })
const origin = config.corsOrigins[0]!

afterAll(async () => {
  await app.http.close()
  await testDb.close()
})

/** Turns the Set-Cookie headers of a response into a Cookie header for the next request. */
function cookieFrom(headers: Record<string, unknown>): string {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  return list.map((c: string) => c.split(';')[0]).join('; ')
}

async function post(url: string, payload: object, cookie?: string) {
  return app.http.inject({
    method: 'POST',
    url,
    payload,
    headers: { origin, ...(cookie ? { cookie } : {}) },
  })
}

async function me(cookie?: string): Promise<MeResponse> {
  const response = await app.http.inject({ method: 'GET', url: '/api/me', headers: cookie ? { cookie } : {} })
  expect(response.statusCode).toBe(200)
  return response.json()
}

describe('accounts', () => {
  it('are announced in /api/config', async () => {
    const response = await app.http.inject({ method: 'GET', url: '/api/config' })
    expect(response.json()).toEqual({ accounts: { enabled: true, providers: [] } })
  })


  it('signs up with e-mail, password and username', async () => {
    const response = await post('/api/auth/sign-up/email', {
      email: 'ana@example.com',
      password: 'correct horse battery',
      name: 'Ana',
      username: 'Ana_Chess',
    })
    expect(response.statusCode).toBe(200)
    const cookie = cookieFrom(response.headers)
    expect(cookie).toContain('session_token')
    // Scripts in the page cannot read the session cookie, and other sites cannot send it in a POST.
    const raw = String(response.headers['set-cookie'])
    expect(raw).toMatch(/HttpOnly/i)
    expect(raw).toMatch(/SameSite=Lax/i)
    expect((await me(cookie)).user).toMatchObject({ username: 'Ana_Chess', displayName: 'Ana_Chess', isGuest: false })
  })

  it('never stores the plain password', async () => {
    const [account] = await testDb.db.select().from(schema.accounts)
    expect(account?.password).toBeTruthy()
    expect(account?.password).not.toContain('correct horse battery')
  })

  it('signs in with the username and rejects a wrong password', async () => {
    const ok = await post('/api/auth/sign-in/username', { username: 'ana_chess', password: 'correct horse battery' })
    expect(ok.statusCode).toBe(200)
    const wrong = await post('/api/auth/sign-in/username', { username: 'ana_chess', password: 'wrong password!' })
    expect(wrong.statusCode).toBe(401)
  })

  it('rejects a username that is taken or too short', async () => {
    const taken = await post('/api/auth/sign-up/email', {
      email: 'other@example.com',
      password: 'another long password',
      name: 'Other',
      username: 'ana_chess',
    })
    expect(taken.statusCode).toBe(400)
    const short = await post('/api/auth/sign-up/email', {
      email: 'short@example.com',
      password: 'another long password',
      name: 'Short',
      username: 'ab',
    })
    expect(short.statusCode).toBe(400)
    const edge = await post('/api/auth/sign-up/email', {
      email: 'edge@example.com',
      password: 'another long password',
      name: 'Edge',
      username: '_edge',
    })
    expect(edge.statusCode).toBe(400)
  })

  it('returns no user without a session', async () => {
    expect(await me()).toEqual({ user: null })
  })

  it('lets a guest play and keep the games after creating an account', async () => {
    const guest = await post('/api/auth/sign-in/anonymous', {})
    expect(guest.statusCode).toBe(200)
    const guestCookie = cookieFrom(guest.headers)
    const guestUser = (await me(guestCookie)).user
    expect(guestUser).toMatchObject({ isGuest: true, username: null })
    expect(guestUser?.displayName).toMatch(/^Guest\d{4}$/)

    await testDb.db.insert(schema.games).values({
      id: 'guest-game',
      whiteId: guestUser!.id,
      initialSeconds: 300,
      incrementSeconds: 0,
      speed: 'blitz',
    })
    await testDb.db.insert(schema.lessonProgress).values({ userId: guestUser!.id, lessonId: 'goal-checkmate', step: 2 })

    const signUp = await post(
      '/api/auth/sign-up/email',
      { email: 'bia@example.com', password: 'a long password here', name: 'Bia', username: 'bia' },
      guestCookie,
    )
    expect(signUp.statusCode).toBe(200)
    const newUser = (await me(cookieFrom(signUp.headers))).user
    expect(newUser).toMatchObject({ username: 'bia', isGuest: false })

    const [game] = await testDb.db.select().from(schema.games).where(eq(schema.games.id, 'guest-game'))
    expect(game?.whiteId).toBe(newUser!.id)
    const [progress] = await testDb.db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, newUser!.id))
    expect(progress?.step).toBe(2)
  })
})

describe('without a database', () => {
  it('runs with accounts disabled', async () => {
    const bare = await buildApp(config)
    expect(bare.auth).toBeNull()
    expect((await bare.http.inject({ method: 'GET', url: '/api/me' })).statusCode).toBe(404)
    expect((await bare.http.inject({ method: 'GET', url: '/api/config' })).json()).toEqual({
      accounts: { enabled: false, providers: [] },
    })
    expect((await bare.http.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200)
    await bare.http.close()
  })
})
