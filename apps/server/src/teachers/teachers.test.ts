import type { PublicProfileResponse, TeacherApplicationResponse, TeachersResponse } from '@chessforall/shared'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'
import { findMember } from '../users/profile.ts'
import { decide, listApplications } from './store.ts'

const testDb = await createTestDb()
const { db } = testDb
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db })
const origin = config.corsOrigins[0]!

afterAll(async () => {
  await app.http.close()
  await testDb.close()
})

const cookieOf = (headers: Record<string, unknown>) => {
  const raw = headers['set-cookie']
  return (Array.isArray(raw) ? raw : [String(raw)]).map((c: string) => c.split(';')[0]).join('; ')
}

async function member(username: string, birthYear: number | null = 1990): Promise<string> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username}@example.com`, password: 'a long password here', name: username, username },
    headers: { origin },
  })
  expect(response.statusCode).toBe(200)
  const cookie = cookieOf(response.headers)
  if (birthYear !== null) {
    const age = await app.http.inject({ method: 'PUT', url: '/api/me/age', payload: { birthYear }, headers: { cookie } })
    expect(age.statusCode).toBe(200)
  }
  return cookie
}

const BIO = 'Jogo há 15 anos, rating 2000 na blitz, gosto de ensinar finais.'
const applyAs = (cookie: string | undefined, payload: object) =>
  app.http.inject({ method: 'POST', url: '/api/teachers/application', payload, headers: cookie ? { cookie } : {} })

describe('volunteer teachers', () => {
  it('needs an account (not a guest)', async () => {
    expect((await applyAs(undefined, { bio: BIO, languages: ['pt'] })).statusCode).toBe(401)
    const guest = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
    expect((await applyAs(cookieOf(guest.headers), { bio: BIO, languages: ['pt'] })).statusCode).toBe(401)
    expect((await app.http.inject({ method: 'GET', url: '/api/teachers/application' })).statusCode).toBe(401)
  })

  it('checks the bio and the languages', async () => {
    const cookie = await member('checker')
    expect((await applyAs(cookie, { bio: 'curta', languages: ['pt'] })).statusCode).toBe(400)
    expect((await applyAs(cookie, { bio: BIO, languages: [] })).statusCode).toBe(400)
    expect((await applyAs(cookie, { bio: BIO, languages: ['xx'] })).statusCode).toBe(400)
    expect((await applyAs(cookie, { bio: BIO, languages: ['pt', 'pt'] })).statusCode).toBe(400)
  })

  it('goes from application to approved teacher, shown on the profile and the list', async () => {
    const cookie = await member('mestre')
    const sent = await applyAs(cookie, { bio: `  ${BIO}  `, languages: ['pt', 'en'] })
    expect(sent.statusCode).toBe(200)
    expect(sent.json<TeacherApplicationResponse>().application).toMatchObject({ status: 'pending', bio: BIO, languages: ['pt', 'en'] })
    expect((await listApplications(db, 'pending')).map((a) => a.username)).toContain('mestre')

    // Not a teacher while pending.
    const before = await app.http.inject({ method: 'GET', url: '/api/users/mestre' })
    expect(before.json<PublicProfileResponse>().teacher).toBeNull()
    expect((await app.http.inject({ method: 'GET', url: '/api/teachers' })).json<TeachersResponse>().teachers).toEqual([])

    const { id } = (await findMember(db, 'mestre'))!
    expect(await decide(db, id, 'approved')).toBe(true)

    const after = await app.http.inject({ method: 'GET', url: '/api/users/mestre' })
    expect(after.json<PublicProfileResponse>().teacher).toMatchObject({ bio: BIO, languages: ['pt', 'en'] })
    const list = (await app.http.inject({ method: 'GET', url: '/api/teachers' })).json<TeachersResponse>()
    expect(list.teachers).toEqual([expect.objectContaining({ username: 'mestre', bio: BIO })])

    // Editing the bio keeps the teacher approved.
    const edited = await applyAs(cookie, { bio: `${BIO} Também aulas em inglês.`, languages: ['en'] })
    expect(edited.json<TeacherApplicationResponse>().application?.status).toBe('approved')
  })

  it('lets only adults with a birth year apply', async () => {
    const noYear = await member('semano', null)
    expect((await applyAs(noYear, { bio: BIO, languages: ['pt'] })).json()).toMatchObject({ error: { code: 'needs_birth_year' } })
    const teen = await member('jovem', new Date().getUTCFullYear() - 16)
    const refused = await applyAs(teen, { bio: BIO, languages: ['pt'] })
    expect(refused.statusCode).toBe(403)
    expect(refused.json()).toMatchObject({ error: { code: 'adult_only' } })
  })

  it('lets a rejected member apply again, back to pending', async () => {
    const cookie = await member('aprendiz')
    await applyAs(cookie, { bio: BIO, languages: ['es'] })
    const { id } = (await findMember(db, 'aprendiz'))!
    await decide(db, id, 'rejected', 'Conte mais sobre a sua experiência')
    const mine = await app.http.inject({ method: 'GET', url: '/api/teachers/application', headers: { cookie } })
    expect(mine.json<TeacherApplicationResponse>().application).toMatchObject({
      status: 'rejected',
      note: 'Conte mais sobre a sua experiência',
    })
    const again = await applyAs(cookie, { bio: `${BIO} Dou aula numa escola.`, languages: ['es'] })
    expect(again.json<TeacherApplicationResponse>().application).toMatchObject({ status: 'pending', note: null, decidedAt: null })
  })
})
