import { PGlite } from '@electric-sql/pglite'
import { STANDARD_START_FEN } from '@chessforall/shared'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from './schema.ts'

// Runs the real migrations on PGlite, an in-memory PostgreSQL, so tests need no Docker.
const client = new PGlite()
const db = drizzle(client, { schema })

beforeAll(async () => {
  await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname })
  await db.insert(schema.users).values([
    { id: 'u1', name: 'Ana', email: 'ana@example.com', username: 'ana' },
    { id: 'u2', name: 'Guest', email: 'guest-u2@guest.local', isAnonymous: true },
  ])
})

afterAll(async () => {
  await client.close()
})

describe('database schema', () => {
  it('creates a game with sensible defaults', async () => {
    const [game] = await db
      .insert(schema.games)
      .values({ id: 'g1', whiteId: 'u1', blackId: 'u2', initialSeconds: 180, incrementSeconds: 2, speed: 'blitz' })
      .returning()
    expect(game).toMatchObject({
      status: 'waiting',
      result: '*',
      winner: null,
      moves: [],
      rated: false,
      initialFen: STANDARD_START_FEN,
    })
  })

  it('stores moves as an ordered array', async () => {
    await db.update(schema.games).set({ moves: ['e2e4', 'e7e5'], status: 'started' }).where(eq(schema.games.id, 'g1'))
    const game = await db.query.games.findFirst({ where: eq(schema.games.id, 'g1') })
    expect(game?.moves).toEqual(['e2e4', 'e7e5'])
  })

  it('rejects values outside the shared enums', async () => {
    await expect(
      db.insert(schema.games).values({
        id: 'g2',
        initialSeconds: 60,
        incrementSeconds: 0,
        speed: 'hyper' as 'bullet',
      }),
    ).rejects.toThrow()
  })

  it('keeps one rating per user and speed, starting at Glicko-2 defaults', async () => {
    const [rating] = await db.insert(schema.ratings).values({ userId: 'u1', speed: 'blitz' }).returning()
    expect(rating).toMatchObject({ rating: 1500, deviation: 350, games: 0 })
    await expect(db.insert(schema.ratings).values({ userId: 'u1', speed: 'blitz' })).rejects.toThrow()
  })

  it('keeps games but forgets the player when a user is deleted', async () => {
    await db.delete(schema.users).where(eq(schema.users.id, 'u2'))
    const game = await db.query.games.findFirst({ where: eq(schema.games.id, 'g1') })
    expect(game?.blackId).toBeNull()
    expect(game?.whiteId).toBe('u1')
  })

  it('deletes ratings and sessions with the user', async () => {
    await db.insert(schema.sessions).values({ id: 's1', token: 't1', userId: 'u1', expiresAt: new Date(Date.now() + 60_000) })
    await db.delete(schema.users).where(eq(schema.users.id, 'u1'))
    expect(await db.select().from(schema.ratings)).toEqual([])
    expect(await db.select().from(schema.sessions)).toEqual([])
  })
})
