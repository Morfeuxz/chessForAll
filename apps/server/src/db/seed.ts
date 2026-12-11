import { STANDARD_START_FEN } from '@chessforall/shared'
import { Chess } from 'chess.js'
import { like } from 'drizzle-orm'
import { loadRootEnv } from '../env.ts'
import { createDb } from './client.ts'
import { games, ratings, users } from './schema.ts'

const SEED_PREFIX = 'seed-'

const playerNames = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eva'] as const
const speeds = ['blitz', 'rapid'] as const

const gamePlans = [
  { white: 0, black: 1, speed: 'blitz', winner: 'white', san: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { white: 1, black: 2, speed: 'rapid', winner: 'black', san: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'] },
  { white: 2, black: 3, speed: 'blitz', winner: null, san: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'e6'] },
  { white: 3, black: 4, speed: 'rapid', winner: 'white', san: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6'] },
  { white: 4, black: 0, speed: 'blitz', winner: 'black', san: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'] },
  { white: 0, black: 2, speed: 'rapid', winner: null, san: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'] },
  { white: 1, black: 3, speed: 'blitz', winner: 'white', san: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
  { white: 2, black: 4, speed: 'rapid', winner: 'black', san: ['Nf3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7'] },
  { white: 3, black: 0, speed: 'blitz', winner: 'white', san: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4'] },
  { white: 4, black: 1, speed: 'rapid', winner: 'black', san: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6'] },
] as const

type Winner = 'white' | 'black' | null
type SeedSpeed = (typeof speeds)[number]

function toUciMoves(sanMoves: readonly string[]): string[] {
  const chess = new Chess(STANDARD_START_FEN)

  return sanMoves.map((san) => {
    const move = chess.move(san)
    return `${move.from}${move.to}${move.promotion ?? ''}`
  })
}

function ratingFor(playerIndex: number, speed: SeedSpeed): number {
  return (speed === 'blitz' ? 1200 : 1300) + playerIndex * 75
}

function resultFor(winner: Winner): '1-0' | '0-1' | '1/2-1/2' {
  if (winner === 'white') return '1-0'
  if (winner === 'black') return '0-1'
  return '1/2-1/2'
}

function ratingDiffFor(side: 'white' | 'black', winner: Winner): number {
  if (winner === null) return 0
  return side === winner ? 8 : -8
}

const usersToInsert = [
  ...playerNames.map((name, index) => ({
    id: `${SEED_PREFIX}user-${index + 1}`,
    name,
    email: `player${index + 1}@example.com`,
    emailVerified: true,
    username: `seed_player_${index + 1}`,
    displayUsername: `seed_player_${index + 1}`,
    isAnonymous: false,
  })),
  {
    id: `${SEED_PREFIX}user-anonymous`,
    name: 'Guest',
    email: 'seed-anonymous@example.com',
    emailVerified: false,
    username: null,
    displayUsername: null,
    isAnonymous: true,
  },
]

const gameRows = gamePlans.map((plan, index) => {
  const speed: SeedSpeed = plan.speed
  const winner: Winner = plan.winner
  const whiteId = `${SEED_PREFIX}user-${plan.white + 1}`
  const blackId = `${SEED_PREFIX}user-${plan.black + 1}`
  const startedAt = new Date(Date.now() - (index + 1) * 60 * 60 * 1000)

  return {
    id: `${SEED_PREFIX}game-${index + 1}`,
    whiteId,
    blackId,
    initialSeconds: speed === 'blitz' ? 300 : 600,
    incrementSeconds: speed === 'blitz' ? 3 : 5,
    speed,
    rated: true,
    initialFen: STANDARD_START_FEN,
    moves: toUciMoves(plan.san),
    status: winner === null ? ('draw' as const) : ('resign' as const),
    result: resultFor(winner),
    winner,
    whiteRating: ratingFor(plan.white, speed),
    blackRating: ratingFor(plan.black, speed),
    whiteRatingDiff: ratingDiffFor('white', winner),
    blackRatingDiff: ratingDiffFor('black', winner),
    startedAt,
    endedAt: new Date(startedAt.getTime() + 15 * 60 * 1000),
  }
})

const ratingsToInsert = playerNames.flatMap((_, playerIndex) => {
  const userId = `${SEED_PREFIX}user-${playerIndex + 1}`

  return speeds.map((speed) => ({
    userId,
    speed,
    rating: ratingFor(playerIndex, speed),
    deviation: 80 + playerIndex * 5,
    volatility: 0.06,
    games: gameRows.filter(
      (game) => game.speed === speed && (game.whiteId === userId || game.blackId === userId),
    ).length,
  }))
})

async function main(): Promise<void> {
  loadRootEnv()

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the database seed while NODE_ENV=production.')
  }

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env or export it before running db:seed.')
  }

  const { db, close } = createDb(databaseUrl)

  try {
    await db.transaction(async (tx) => {
      // Only rows reserved for this script are removed; real users and games are untouched.
      await tx.delete(games).where(like(games.id, `${SEED_PREFIX}%`))
      await tx.delete(ratings).where(like(ratings.userId, `${SEED_PREFIX}%`))
      await tx.delete(users).where(like(users.id, `${SEED_PREFIX}%`))

      await tx.insert(users).values(usersToInsert)
      await tx.insert(ratings).values(ratingsToInsert)
      await tx.insert(games).values(gameRows)
    })

    console.log(
      `Database seed complete: ${usersToInsert.length} users, ${ratingsToInsert.length} ratings, ${gameRows.length} games.`,
    )
  } finally {
    await close()
  }
}

main().catch((error: unknown) => {
  console.error('Database seed failed:', error)
  process.exitCode = 1
})
