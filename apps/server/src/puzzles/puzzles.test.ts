import type { ErrorResponse, PuzzleAttemptResponse, PuzzleResponse, RatingsResponse } from '@chessforall/shared'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { importLichessPuzzles, importStarterPuzzles, parseLichessLine } from './import.ts'
import { nextPuzzle } from './store.ts'
import { STARTER_PUZZLES } from './starter.ts'

const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags'
// Made-up lines in the Lichess format (the same smothered mate, at three ratings).
const line = (id: string, rating: number, popularity = 90, plays = 1000) =>
  `${id},r6k/p5pp/7N/8/2Q5/8/5PPP/6K1 b - - 0 1,a7a6 c4g8 a8g8 h6f7,${rating},80,${popularity},${plays},mate mateIn2 smotheredMate,https://example.org/game#1,`

describe('parseLichessLine', () => {
  it('reads a line', () => {
    expect(parseLichessLine(line('Ab1', 1520))).toMatchObject({
      id: 'Ab1',
      moves: ['a7a6', 'c4g8', 'a8g8', 'h6f7'],
      rating: 1520,
      ratingDeviation: 80,
      ratingBucket: 30,
      popularity: 90,
      plays: 1000,
      themes: ['mate', 'mateIn2', 'smotheredMate'],
      gameUrl: 'https://example.org/game#1',
      openingTags: [],
      source: 'lichess',
    })
  })

  it('skips the header and broken lines', () => {
    expect(parseLichessLine(HEADER)).toBeNull()
    expect(parseLichessLine('')).toBeNull()
    expect(parseLichessLine('x,not a fen,e2e4 e7e5,1500,80,90,10,mate,,')).toBeNull()
    expect(parseLichessLine(line('bad id!', 1500))).toBeNull()
  })
})

describe('importLichessPuzzles', () => {
  it('imports, filters, honours the limit and can run again', async () => {
    const { db, close } = await createTestDb()
    const lines = [HEADER, line('Aa1', 1500), line('Aa2', 1600, 10), line('Aa3', 1700, 90, 5), line('Aa4', 1800), line('Aa5', 1900)]
    const options = { minPopularity: 50, minPlays: 100, batchSize: 1 }
    expect(await importLichessPuzzles(db, lines, { ...options, limit: 2 })).toBe(2)
    expect(await importLichessPuzzles(db, lines, options)).toBe(3)
    const ids = (await db.select({ id: schema.puzzles.id }).from(schema.puzzles)).map((r) => r.id).sort()
    expect(ids).toEqual(['Aa1', 'Aa4', 'Aa5'])
    await close()
  })
})

describe('nextPuzzle', () => {
  it('picks the nearest rating, skips tried puzzles and repeats only at the end', async () => {
    const { db, close } = await createTestDb()
    await importLichessPuzzles(db, [line('Bb1', 1000), line('Bb2', 1510), line('Bb3', 2400)])
    expect((await nextPuzzle(db, 1500, null))?.id).toBe('Bb2')
    expect((await nextPuzzle(db, 2300, null))?.id).toBe('Bb3')

    await db.insert(schema.users).values({ id: 'u1', name: 'u1', email: 'u1@example.com' })
    await db.insert(schema.puzzleAttempts).values({ userId: 'u1', puzzleId: 'Bb2', solved: true })
    expect((await nextPuzzle(db, 1500, 'u1'))?.id).toBe('Bb1')
    await db.insert(schema.puzzleAttempts).values([
      { userId: 'u1', puzzleId: 'Bb1', solved: true },
      { userId: 'u1', puzzleId: 'Bb3', solved: false },
    ])
    expect(await nextPuzzle(db, 1500, 'u1')).not.toBeNull()
    await close()
  })

  it('answers null without puzzles', async () => {
    const { db, close } = await createTestDb()
    expect(await nextPuzzle(db, 1500, null)).toBeNull()
    await close()
  })
})

describe('puzzle routes', async () => {
  const testDb = await createTestDb()
  const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
  const app = await buildApp(config, { db: testDb.db })
  const origin = config.corsOrigins[0]!
  afterAll(async () => {
    await app.http.close()
    await testDb.close()
  })

  const cookieOf = (raw: string | string[] | number | undefined) =>
    (Array.isArray(raw) ? raw : [String(raw)]).map((c) => c.split(';')[0]).join('; ')
  const member = async (username: string) => {
    const response = await app.http.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: { email: `${username}@example.com`, password: 'a long enough password', name: username, username },
      headers: { origin },
    })
    return cookieOf(response.headers['set-cookie'])
  }
  const guest = async () => {
    const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
    return cookieOf(response.headers['set-cookie'])
  }
  const get = (url: string, cookie?: string) => app.http.inject({ method: 'GET', url, headers: cookie ? { cookie } : {} })
  const attempt = (id: string, moves: unknown, cookie?: string) =>
    app.http.inject({ method: 'POST', url: `/api/puzzles/${id}/attempt`, payload: { moves }, headers: cookie ? { cookie } : {} })

  it('answers 404 before any puzzle is imported', async () => {
    const response = await get('/api/puzzles/next')
    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorResponse>().error.code).toBe('no_puzzles')
  })

  it('serves the next puzzle and a puzzle by id', async () => {
    await importStarterPuzzles(testDb.db)
    const next = await get('/api/puzzles/next')
    expect(next.statusCode).toBe(200)
    const body = next.json<PuzzleResponse>()
    expect(body.rating).toBeNull()
    expect(body.puzzle).not.toHaveProperty('ratingDeviation')

    const byId = (await get('/api/puzzles/cfa-10')).json<PuzzleResponse>()
    expect(byId.puzzle).toEqual({
      id: 'cfa-10',
      fen: STARTER_PUZZLES[9]!.fen,
      moves: STARTER_PUZZLES[9]!.moves,
      rating: 1600,
      themes: STARTER_PUZZLES[9]!.themes,
      gameUrl: null,
    })
    expect((await get('/api/puzzles/nope')).statusCode).toBe(404)
  })

  it('judges attempts of visitors without storing them', async () => {
    expect((await attempt('cfa-10', ['c4g8', 'h6f7'])).json<PuzzleAttemptResponse>()).toEqual({
      solved: true,
      rating: null,
      ratingDiff: null,
    })
    expect((await attempt('cfa-10', ['c4c5'])).json<PuzzleAttemptResponse>().solved).toBe(false)
    expect((await attempt('cfa-10', 'c4g8')).statusCode).toBe(400)
    expect((await attempt('cfa-10', Array(40).fill('a1a2'))).statusCode).toBe(400)
    expect((await attempt('nope', [])).statusCode).toBe(404)
  })

  it('rates the first attempt of a member only', async () => {
    const cookie = await member('puzzler')
    const start = (await get('/api/puzzles/next', cookie)).json<PuzzleResponse>()
    expect(start.rating).toMatchObject({ rating: 1500, attempts: 0, provisional: true })

    const won = (await attempt('cfa-10', ['c4g8', 'h6f7'], cookie)).json<PuzzleAttemptResponse>()
    expect(won.solved).toBe(true)
    expect(won.ratingDiff).toBeGreaterThan(0)
    expect(won.rating).toMatchObject({ rating: 1500 + won.ratingDiff!, attempts: 1 })

    const again = (await attempt('cfa-10', ['c4c5'], cookie)).json<PuzzleAttemptResponse>()
    expect(again).toEqual({ solved: false, rating: won.rating, ratingDiff: null })

    const lost = (await attempt('cfa-01', ['d1d7'], cookie)).json<PuzzleAttemptResponse>()
    expect(lost.solved).toBe(false)
    expect(lost.ratingDiff).toBeLessThan(0)

    const ratings = (await get('/api/me/ratings', cookie)).json<RatingsResponse>()
    expect(ratings.puzzle).toMatchObject({ rating: won.rating!.rating + lost.ratingDiff!, attempts: 2 })

    // Tried puzzles are not served again while others are left.
    const tried = new Set(['cfa-10', 'cfa-01'])
    for (let i = 0; i < 5; i++) {
      expect(tried.has((await get('/api/puzzles/next', cookie)).json<PuzzleResponse>().puzzle.id)).toBe(false)
    }
  })

  it('stores guests attempts without a rating', async () => {
    const cookie = await guest()
    expect((await get('/api/puzzles/next', cookie)).json<PuzzleResponse>().rating).toBeNull()
    expect((await attempt('cfa-05', ['h5h7'], cookie)).json<PuzzleAttemptResponse>()).toEqual({
      solved: true,
      rating: null,
      ratingDiff: null,
    })
    const rows = await testDb.db.select().from(schema.puzzleAttempts)
    expect(rows.some((r) => r.puzzleId === 'cfa-05' && r.ratingDiff === null)).toBe(true)
  })
})
