import type { AgeResponse } from '@chessforall/shared'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'

const testDb = await createTestDb()
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db: testDb.db })
const origin = config.corsOrigins[0]!

afterAll(async () => {
  await app.http.close()
  await testDb.close()
})

const cookieOf = (headers: Record<string, unknown>) => {
  const raw = headers['set-cookie']
  return (Array.isArray(raw) ? raw : [String(raw)]).map((c: string) => c.split(';')[0]).join('; ')
}
const putAge = (cookie: string | undefined, birthYear: unknown) =>
  app.http.inject({ method: 'PUT', url: '/api/me/age', payload: { birthYear }, headers: cookie ? { cookie } : {} })

describe('birth year', () => {
  it('is for members only', async () => {
    expect((await app.http.inject({ method: 'GET', url: '/api/me/age' })).statusCode).toBe(401)
    const guest = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
    expect((await putAge(cookieOf(guest.headers), 2000)).statusCode).toBe(401)
  })

  it('is set once and gives the age group', async () => {
    const signUp = await app.http.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: { email: 'idade@example.com', password: 'a long password here', name: 'idade', username: 'idade' },
      headers: { origin },
    })
    const cookie = cookieOf(signUp.headers)
    const empty = await app.http.inject({ method: 'GET', url: '/api/me/age', headers: { cookie } })
    expect(empty.json<AgeResponse>()).toEqual({ birthYear: null, ageGroup: 'unknown' })

    expect((await putAge(cookie, 1850)).statusCode).toBe(400)
    expect((await putAge(cookie, '2000')).statusCode).toBe(400)
    const year = new Date().getUTCFullYear() - 15
    const saved = await putAge(cookie, year)
    expect(saved.json<AgeResponse>()).toEqual({ birthYear: year, ageGroup: 'minor' })
    // A minor cannot turn into an adult by changing the year.
    const again = await putAge(cookie, 1980)
    expect(again.statusCode).toBe(409)
    expect(again.json()).toMatchObject({ error: { code: 'already_set' } })
  })
})
