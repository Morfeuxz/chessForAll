import type { GamesResponse, PublicProfileResponse } from '@chessforall/shared'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'

const testDb = await createTestDb()
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db: testDb.db })
const origin = config.corsOrigins[0]!

afterAll(async () => {
  await app.http.close()
  await testDb.close()
})

async function member(username: string): Promise<string> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username.toLowerCase()}@example.com`, password: 'a long enough password', name: username, username },
    headers: { origin },
  })
  return response.json<{ user: { id: string } }>().user.id
}

const ana = await member('Ana_Paula')
const bia = await member('bia')
const guest = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
const guestName = guest.json<{ user: { name: string } }>().user.name

let n = 0
async function game(values: Partial<typeof schema.games.$inferInsert>) {
  n++
  await testDb.db.insert(schema.games).values({
    id: `p${n}`,
    whiteId: ana,
    blackId: bia,
    initialSeconds: 180,
    incrementSeconds: 0,
    speed: 'blitz',
    status: 'resign',
    result: '1-0',
    winner: 'white',
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, n)),
    ...values,
  })
}
await game({})
await game({ whiteId: bia, blackId: ana })
await game({ status: 'draw', result: '1/2-1/2', winner: null })
await game({ status: 'aborted', result: '*', winner: null })
await game({ status: 'started', result: '*', winner: null })

const get = (url: string) => app.http.inject({ method: 'GET', url })

describe('public profile', () => {
  it('shows a member by username, in any case', async () => {
    const response = await get('/api/users/ana_paula')
    expect(response.statusCode).toBe(200)
    const profile = response.json<PublicProfileResponse>()
    expect(profile.user).toMatchObject({ id: ana, username: 'Ana_Paula' })
    expect(profile.stats).toEqual({ games: 3, wins: 1, losses: 1, draws: 1 })
    expect(profile.ratings).toEqual([])
    expect(profile.puzzle).toBeNull()
    expect((await get('/api/users/ANA_PAULA')).json<PublicProfileResponse>().user.id).toBe(ana)
  })

  it('has no e-mail or other private data', async () => {
    const body = (await get('/api/users/bia')).body
    expect(body).not.toContain('@example.com')
  })

  it('answers 404 for unknown names, guests and odd input', async () => {
    expect((await get('/api/users/nobody')).statusCode).toBe(404)
    expect((await get(`/api/users/${encodeURIComponent(guestName)}`)).statusCode).toBe(404)
    expect((await get('/api/users/a%20b')).statusCode).toBe(404)
  })

  it('lists the finished games of a member', async () => {
    const page = (await get('/api/users/bia/games?limit=2')).json<GamesResponse>()
    expect(page.games.map((g) => g.id)).toEqual(['p3', 'p2'])
    const rest = (await get(`/api/users/bia/games?before=${encodeURIComponent(page.next!)}`)).json<GamesResponse>()
    expect(rest.games.map((g) => g.id)).toEqual(['p1'])
    expect((await get('/api/users/bia/games?limit=0')).statusCode).toBe(400)
    expect((await get('/api/users/nobody/games')).statusCode).toBe(404)
  })
})
