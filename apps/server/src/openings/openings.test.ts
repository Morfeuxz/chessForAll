import type { ErrorResponse, ExplorerResponse } from '@chessforall/shared'
import { positionKey, STANDARD_START_FEN } from '@chessforall/shared'
import { Chess } from 'chess.js'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import * as schema from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { openingName, openingNames, parseOpeningNames } from './names.ts'
import { addGameToExplorer, backfillExplorer, countsInExplorer, explore, explorerSteps } from './store.ts'

const fenAfter = (...sans: string[]) => {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return chess.fen()
}
const uciOf = (...sans: string[]) => {
  const chess = new Chess()
  return sans.map((san) => {
    const move = chess.move(san)
    return move.from + move.to + (move.promotion ?? '')
  })
}

describe('opening names', () => {
  // The first call parses the whole names.tsv with chess.js: a few seconds on a busy CI runner.
  it('names well-known openings', { timeout: 30_000 }, () => {
    expect(openingNames().size).toBeGreaterThan(3000)
    expect(openingName(fenAfter('e4', 'e5', 'Nf3', 'Nc6', 'Bc4'))).toEqual({ eco: 'C50', name: 'Italian Game' })
    expect(openingName(fenAfter('e4', 'c5'))).toEqual({ eco: 'B20', name: 'Sicilian Defense' })
    expect(openingName(STANDARD_START_FEN)).toBeNull()
  })

  it('finds the name after a different move order', () => {
    // Queen's Gambit Declined reached by 1. c4 e6 2. d4 d5 instead of 1. d4 d5 2. c4 e6.
    expect(openingName(fenAfter('c4', 'e6', 'd4', 'd5'))).toEqual(openingName(fenAfter('d4', 'd5', 'c4', 'e6')))
  })

  it('keeps the first name of a position and skips broken lines', () => {
    const names = parseOpeningNames('eco\tname\tpgn\nA\tFirst\t1. e4\nB\tSecond\t1. e4\nC\tBroken\t1. e5\n')
    expect([...names.values()]).toEqual([{ eco: 'A', name: 'First' }])
  })
})

describe('explorerSteps', () => {
  it('lists each position and move once, with SAN', () => {
    const moves = uciOf('Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6')
    const steps = explorerSteps(moves)
    expect(steps.map((s) => s.san)).toEqual(['Nf3', 'Nf6', 'Ng1', 'Ng8'])
    expect(steps[0]?.position).toBe(positionKey(STANDARD_START_FEN))
  })

  it('stops at an illegal move and after the first plies', () => {
    expect(explorerSteps(['e2e4', 'e2e4', 'e7e5'])).toHaveLength(1)
    const long = uciOf(...Array.from({ length: 10 }, () => ['Nf3', 'Nf6', 'Ng1', 'Ng8']).flat())
    expect(explorerSteps(long).length).toBeLessThanOrEqual(30)
  })
})

describe('explorer store and API', async () => {
  const testDb = await createTestDb()
  const { db } = testDb
  const app = await buildApp({ ...loadConfig({}), logLevel: 'silent', prettyLogs: false }, { db })
  afterAll(async () => {
    await app.http.close()
    await testDb.close()
  })

  let n = 0
  const insertGame = async (sans: string[], winner: 'white' | 'black' | null, status: 'checkmate' | 'resign' | 'draw' | 'aborted' = winner ? 'resign' : 'draw') => {
    const id = `g${++n}`
    const row = { id, initialSeconds: 300, incrementSeconds: 0, speed: 'blitz' as const, moves: uciOf(...sans), status, winner }
    await db.insert(schema.games).values(row)
    return { ...row, initialFen: STANDARD_START_FEN }
  }

  it('only counts finished games from the standard start', () => {
    const base = { id: 'x', initialFen: STANDARD_START_FEN, moves: ['e2e4'], winner: null }
    expect(countsInExplorer({ ...base, status: 'draw' })).toBe(true)
    expect(countsInExplorer({ ...base, status: 'aborted' })).toBe(false)
    expect(countsInExplorer({ ...base, status: 'started' })).toBe(false)
    expect(countsInExplorer({ ...base, status: 'draw', initialFen: fenAfter('e4') })).toBe(false)
  })

  it('counts each game once and sums the results', async () => {
    const first = await insertGame(['e4', 'e5', 'Nf3'], 'white')
    expect(await addGameToExplorer(db, first)).toBe(true)
    expect(await addGameToExplorer(db, first)).toBe(false)
    await addGameToExplorer(db, await insertGame(['e4', 'c5'], 'black'))
    await addGameToExplorer(db, await insertGame(['d4', 'd5'], null))

    const start = await explore(db, STANDARD_START_FEN)
    expect(start).toMatchObject({ opening: null, white: 1, draws: 1, black: 1 })
    expect(start.moves[0]).toMatchObject({ uci: 'e2e4', san: 'e4', white: 1, draws: 0, black: 1 })
    expect(start.moves[0]?.opening?.name).toBe("King's Pawn Game")
    expect(start.moves[1]).toMatchObject({ uci: 'd2d4', draws: 1 })

    const afterE4 = await explore(db, fenAfter('e4'))
    expect(afterE4.moves.map((m) => m.san).sort()).toEqual(['c5', 'e5'])
  })

  it('fills in games played before, skipping aborted ones', async () => {
    await insertGame(['e4', 'e6'], 'white')
    await insertGame(['e4', 'e6'], null, 'aborted')
    expect(await backfillExplorer(db)).toBe(1)
    expect(await backfillExplorer(db)).toBe(0)
    const afterE4 = await explore(db, fenAfter('e4'))
    expect(afterE4.moves.find((m) => m.san === 'e6')).toMatchObject({ white: 1, draws: 0, black: 0 })
  })

  it('answers GET /api/openings', async () => {
    const response = await app.http.inject({ method: 'GET', url: '/api/openings' })
    expect(response.statusCode).toBe(200)
    const body: ExplorerResponse = response.json()
    expect(body.position).toBe(positionKey(STANDARD_START_FEN))
    expect(body.moves.length).toBeGreaterThan(0)

    const italian = fenAfter('e4', 'e5', 'Nf3', 'Nc6', 'Bc4')
    const named = await app.http.inject({ method: 'GET', url: `/api/openings?fen=${encodeURIComponent(italian)}` })
    expect(named.json<ExplorerResponse>()).toMatchObject({ opening: { eco: 'C50' }, moves: [] })
  })

  it('refuses an invalid FEN', async () => {
    const response = await app.http.inject({ method: 'GET', url: '/api/openings?fen=not-a-fen' })
    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorResponse>().error.code).toBe('bad_request')
  })
})
