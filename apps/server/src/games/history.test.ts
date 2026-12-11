import type { GamesResponse } from '@chessforall/shared'
import { Chess } from 'chess.js'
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

async function member(username: string): Promise<{ cookie: string; id: string }> {
  const response = await app.http.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: `${username}@example.com`, password: 'a long enough password', name: username, username },
    headers: { origin },
  })
  const raw = response.headers['set-cookie']
  const cookie = (Array.isArray(raw) ? raw : [String(raw)]).map((c) => c.split(';')[0]).join('; ')
  return { cookie, id: response.json<{ user: { id: string } }>().user.id }
}

const ana = await member('ana')
const bia = await member('bia')

let n = 0
async function game(values: Partial<typeof schema.games.$inferInsert>) {
  n++
  await testDb.db.insert(schema.games).values({
    id: `g${n}`,
    whiteId: ana.id,
    blackId: bia.id,
    initialSeconds: 180,
    incrementSeconds: 2,
    speed: 'blitz',
    status: 'resign',
    result: '1-0',
    winner: 'white',
    moves: ['e2e4', 'e7e5'],
    createdAt: new Date(Date.UTC(2026, 11, 1, 12, n)),
    startedAt: new Date(Date.UTC(2026, 11, 1, 12, n)),
    ...values,
  })
  return `g${n}`
}

const finished = [await game({}), await game({ status: 'draw', result: '1/2-1/2', winner: null }), await game({})]
await game({ status: 'aborted', result: '*', winner: null })
await game({ status: 'started', result: '*', winner: null })
const rated = await game({
  rated: true,
  whiteRating: 1500,
  blackRating: 1520,
  whiteRatingDiff: -8,
  blackRatingDiff: 8,
  status: 'checkmate',
  result: '0-1',
  winner: 'black',
  moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
})

const list = async (cookie: string, query = '') =>
  app.http.inject({ method: 'GET', url: `/api/me/games${query}`, headers: { cookie } })

describe('GET /api/me/games', () => {
  it('needs a session and valid paging', async () => {
    expect((await app.http.inject({ method: 'GET', url: '/api/me/games' })).statusCode).toBe(401)
    expect((await list(ana.cookie, '?limit=0')).statusCode).toBe(400)
    expect((await list(ana.cookie, '?limit=51')).statusCode).toBe(400)
    expect((await list(ana.cookie, '?before=nope')).statusCode).toBe(400)
  })

  it('lists finished games, newest first, without aborted or ongoing ones', async () => {
    const body = (await list(bia.cookie)).json<GamesResponse>()
    expect(body.games.map((g) => g.id)).toEqual([rated, ...[...finished].reverse()])
    expect(body.next).toBeNull()
    expect(body.games[0]).toMatchObject({
      white: { username: 'ana', rating: 1500 },
      black: { username: 'bia', rating: 1520 },
      ratingDiff: { white: -8, black: 8 },
      plies: 4,
      result: '0-1',
    })
  })

  it('pages with next', async () => {
    const first = (await list(ana.cookie, '?limit=2')).json<GamesResponse>()
    expect(first.games).toHaveLength(2)
    expect(first.next).not.toBeNull()
    const second = (await list(ana.cookie, `?limit=2&before=${encodeURIComponent(first.next!)}`)).json<GamesResponse>()
    expect(second.games.map((g) => g.id)).toEqual([finished[1], finished[0]])
    expect(second.next).toBeNull()
  })
})

describe('GET /api/games/:id/pgn', () => {
  it('exports headers and moves that chess.js can load back', async () => {
    const response = await app.http.inject({ method: 'GET', url: `/api/games/${rated}/pgn` })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/x-chess-pgn')
    expect(response.headers['content-disposition']).toContain(`chessforall-${rated}.pgn`)
    const pgn = response.body
    expect(pgn).toContain('[White "ana"]')
    expect(pgn).toContain('[Result "0-1"]')
    expect(pgn).toContain('[WhiteElo "1500"]')
    expect(pgn).toContain('[BlackRatingDiff "+8"]')
    expect(pgn).toContain('[TimeControl "180+2"]')
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1')
    const chess = new Chess()
    chess.loadPgn(pgn)
    expect(chess.isCheckmate()).toBe(true)
  })

  it('ends with the result even when the position is not final', async () => {
    const pgn = (await app.http.inject({ method: 'GET', url: `/api/games/${finished[0]}/pgn` })).body
    expect(pgn.trim().endsWith('1. e4 e5 1-0')).toBe(true)
  })

  it('404s on unknown ids', async () => {
    expect((await app.http.inject({ method: 'GET', url: '/api/games/nope/pgn' })).statusCode).toBe(404)
  })
})
