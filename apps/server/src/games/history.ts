import type { GameSummary, PlayerInfo } from '@chessforall/shared'
import { Chess } from 'chess.js'
import { and, desc, eq, inArray, lt, notInArray, or } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'

type GameRow = typeof schema.games.$inferSelect
type UserRow = typeof schema.users.$inferSelect

const UNFINISHED = ['waiting', 'started', 'aborted'] as const
export const MAX_PAGE = 50

const nameOf = (u: UserRow) => (u.isAnonymous ? u.name : (u.displayUsername ?? u.username ?? u.name))

async function usersById(db: AppDb, ids: (string | null)[]): Promise<Map<string, UserRow>> {
  const wanted = [...new Set(ids.filter((id): id is string => id !== null))]
  if (wanted.length === 0) return new Map()
  const rows = await db.select().from(schema.users).where(inArray(schema.users.id, wanted))
  return new Map(rows.map((u) => [u.id, u]))
}

function player(users: Map<string, UserRow>, id: string | null, rating: number | null): PlayerInfo | null {
  const u = id ? users.get(id) : undefined
  if (!u) return null
  return { id: u.id, username: nameOf(u), isGuest: u.isAnonymous, ...(rating !== null && !u.isAnonymous ? { rating } : {}) }
}

function summary(row: GameRow, users: Map<string, UserRow>): GameSummary {
  return {
    id: row.id,
    white: player(users, row.whiteId, row.whiteRating),
    black: player(users, row.blackId, row.blackRating),
    timeControl: { initialSeconds: row.initialSeconds, incrementSeconds: row.incrementSeconds },
    speed: row.speed,
    rated: row.rated,
    status: row.status,
    result: row.result,
    winner: row.winner,
    ratingDiff:
      row.whiteRatingDiff !== null && row.blackRatingDiff !== null
        ? { white: row.whiteRatingDiff, black: row.blackRatingDiff }
        : null,
    plies: row.moves.length,
    endedAt: row.endedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}

/** Finished games of a user, newest first; `before` is the createdAt of the last game already seen. */
export async function listGames(
  db: AppDb,
  userId: string,
  { before, limit }: { before: Date | null; limit: number },
): Promise<{ games: GameSummary[]; next: string | null }> {
  const rows = await db
    .select()
    .from(schema.games)
    .where(
      and(
        or(eq(schema.games.whiteId, userId), eq(schema.games.blackId, userId)),
        notInArray(schema.games.status, [...UNFINISHED]),
        before ? lt(schema.games.createdAt, before) : undefined,
      ),
    )
    .orderBy(desc(schema.games.createdAt))
    .limit(limit + 1)
  const page = rows.slice(0, limit)
  const users = await usersById(
    db,
    page.flatMap((r) => [r.whiteId, r.blackId]),
  )
  return {
    games: page.map((r) => summary(r, users)),
    next: rows.length > limit ? page.at(-1)!.createdAt.toISOString() : null,
  }
}

const TERMINATION: Partial<Record<GameRow['status'], string>> = {
  timeout: 'time forfeit',
}

const pgnDate = (d: Date) =>
  `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`

/** The game as PGN, with the usual headers. Null when it does not exist. */
export async function gamePgn(db: AppDb, gameId: string, siteUrl: string): Promise<string | null> {
  if (!/^[A-Za-z0-9-]{1,32}$/.test(gameId)) return null
  const row = await db.query.games.findFirst({ where: eq(schema.games.id, gameId) })
  if (!row) return null
  const users = await usersById(db, [row.whiteId, row.blackId])
  const chess = new Chess(row.initialFen)
  for (const uci of row.moves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
  }
  const name = (id: string | null) => {
    const u = id ? users.get(id) : undefined
    return u ? nameOf(u) : '?'
  }
  const headers: [string, string][] = [
    ['Event', row.rated ? 'Rated game' : 'Casual game'],
    ['Site', `${siteUrl.replace(/\/$/, '')}/jogar/${row.id}`],
    ['Date', pgnDate(row.startedAt ?? row.createdAt)],
    ['White', name(row.whiteId)],
    ['Black', name(row.blackId)],
    ['Result', row.result],
    ['TimeControl', `${row.initialSeconds}+${row.incrementSeconds}`],
  ]
  if (row.whiteRating !== null) headers.push(['WhiteElo', String(row.whiteRating)])
  if (row.blackRating !== null) headers.push(['BlackElo', String(row.blackRating)])
  if (row.whiteRatingDiff !== null) headers.push(['WhiteRatingDiff', signed(row.whiteRatingDiff)])
  if (row.blackRatingDiff !== null) headers.push(['BlackRatingDiff', signed(row.blackRatingDiff)])
  const termination = TERMINATION[row.status] ?? (row.status === 'started' || row.status === 'waiting' ? 'unterminated' : 'normal')
  headers.push(['Termination', termination])
  if (row.initialFen !== new Chess().fen()) headers.push(['SetUp', '1'], ['FEN', row.initialFen])
  for (const [key, value] of headers) chess.setHeader(key, value)
  // chess.js ends the movetext with the result only when the position is final; always add it.
  const pgn = chess.pgn()
  return pgn.trimEnd().endsWith(row.result) ? `${pgn}\n` : `${pgn} ${row.result}\n`
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
