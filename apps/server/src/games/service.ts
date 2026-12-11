import {
  type Color,
  type CreateGameRequest,
  type GameOverEvent,
  type GameState,
  type MovePlayedEvent,
  type PlayerInfo,
  type Speed,
  speedOf,
  STANDARD_START_FEN,
  type TimeControl,
} from '@chessforall/shared'
import { Chess } from 'chess.js'
import { eq, inArray } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { isProvisional } from '../ratings/glicko2.ts'
import { applyRatedGame, loadRatings } from '../ratings/store.ts'
import { addGameToExplorer, countsInExplorer } from '../openings/store.ts'
import { newGameId } from './ids.ts'
import {
  checkFlag,
  finish,
  type LiveGame,
  opposite,
  playMove,
  remainingMs,
  sideToMove,
  start,
  toGameState,
} from './live.ts'

export interface GameEvents {
  state(gameId: string, state: GameState): void
  move(gameId: string, event: MovePlayedEvent): void
  over(gameId: string, event: GameOverEvent): void
  drawOffer(gameId: string, by: Color): void
}

export type ServiceError = {
  code: 'not_found' | 'bad_request' | 'not_your_turn' | 'illegal_move' | 'game_over' | 'unauthorized' | 'rate_limited'
  message: string
}
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: ServiceError }

const ok = <T>(data: T): Result<T> => ({ ok: true, data })
const fail = (code: ServiceError['code'], message: string): Result<never> => ({ ok: false, error: { code, message } })

/**
 * Online games: the server is the authority. Games being played live in memory
 * (one server process for now); every change is also saved to PostgreSQL, so a
 * game can be reloaded after a restart.
 */
export class GameService {
  private live = new Map<string, LiveGame>()
  private timers = new Map<string, NodeJS.Timeout>()
  /** Saves run one after another per game, in order. */
  private saving = new Map<string, Promise<void>>()

  private readonly db: AppDb
  private readonly events: GameEvents
  private readonly log: FastifyBaseLogger
  private readonly now: () => number

  constructor(db: AppDb, events: GameEvents, log: FastifyBaseLogger, now: () => number = Date.now) {
    this.db = db
    this.events = events
    this.log = log
    this.now = now
  }

  async create(userId: string, request: CreateGameRequest): Promise<string> {
    const color: Color = request.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : request.color
    const id = newGameId()
    const ms = request.timeControl.initialSeconds * 1000
    await this.db.insert(schema.games).values({
      id,
      whiteId: color === 'white' ? userId : null,
      blackId: color === 'black' ? userId : null,
      initialSeconds: request.timeControl.initialSeconds,
      incrementSeconds: request.timeControl.incrementSeconds,
      speed: speedOf(request.timeControl),
      rated: false,
      whiteMs: ms,
      blackMs: ms,
    })
    return id
  }

  /**
   * Game between two paired players; it starts at once (the clock waits for the
   * first moves). Rated when neither player is a guest.
   */
  async createMatch(whiteId: string, blackId: string, timeControl: TimeControl): Promise<string> {
    const id = newGameId()
    const ms = timeControl.initialSeconds * 1000
    const now = new Date(this.now())
    const speed = speedOf(timeControl)
    const players = await this.playerInfos([whiteId, blackId], speed)
    const white = players.get(whiteId)
    const black = players.get(blackId)
    const rated = white !== undefined && black !== undefined && !white.isGuest && !black.isGuest
    await this.db.insert(schema.games).values({
      id,
      whiteId,
      blackId,
      initialSeconds: timeControl.initialSeconds,
      incrementSeconds: timeControl.incrementSeconds,
      speed,
      rated,
      whiteRating: rated ? (white.rating ?? null) : null,
      blackRating: rated ? (black.rating ?? null) : null,
      status: 'started',
      startedAt: now,
      lastMoveAt: now,
      whiteMs: ms,
      blackMs: ms,
    })
    return id
  }

  async getState(gameId: string): Promise<GameState | null> {
    const game = await this.load(gameId)
    if (!game) return null
    this.settleFlag(game)
    return toGameState(game, this.now())
  }

  /**
   * A user opens the game. If a seat is free and the user is not already seated,
   * they take it and the game starts. Everyone else watches.
   */
  async join(gameId: string, userId: string | null): Promise<Result<GameState>> {
    const game = await this.load(gameId)
    if (!game) return fail('not_found', 'Game not found')
    this.settleFlag(game)

    const seated = userId !== null && (game.whiteId === userId || game.blackId === userId)
    if (game.status === 'waiting' && userId !== null && !seated) {
      const user = await this.playerInfo(userId, game.speed)
      if (!user) return fail('unauthorized', 'Unknown user')
      if (game.whiteId === null) {
        game.whiteId = userId
        game.white = user
      } else {
        game.blackId = userId
        game.black = user
      }
      start(game, this.now())
      this.save(game, { startedAt: new Date(this.now()) })
      this.events.state(game.id, toGameState(game, this.now()))
    }
    return ok(toGameState(game, this.now()))
  }

  async move(gameId: string, userId: string | null, uci: string, ply: number): Promise<Result> {
    const found = await this.seat(gameId, userId)
    if (!found.ok) return found
    const { game, color } = found.data
    const outcome = playMove(game, color, uci, ply, this.now())
    if (!outcome.ok) return fail(outcome.code as ServiceError['code'], outcome.message)
    if (outcome.move) this.events.move(game.id, outcome.move)
    if (outcome.over) this.end(game, outcome.over)
    else {
      this.save(game)
      this.armTimer(game)
    }
    return outcome.move ? ok(undefined) : fail('game_over', 'Time is up')
  }

  async resign(gameId: string, userId: string | null): Promise<Result> {
    const found = await this.seat(gameId, userId, { started: true })
    if (!found.ok) return found
    const { game, color } = found.data
    this.end(game, finish(game, 'resign', opposite(color)))
    return ok(undefined)
  }

  /** Offers a draw, or accepts the opponent's pending offer. */
  async offerDraw(gameId: string, userId: string | null): Promise<Result> {
    const found = await this.seat(gameId, userId, { started: true })
    if (!found.ok) return found
    const { game, color } = found.data
    if (game.drawOffer === opposite(color)) {
      this.end(game, finish(game, 'draw', null))
    } else if (game.drawOffer === null) {
      game.drawOffer = color
      this.events.drawOffer(game.id, color)
    }
    return ok(undefined)
  }

  async declineDraw(gameId: string, userId: string | null): Promise<Result> {
    const found = await this.seat(gameId, userId, { started: true })
    if (!found.ok) return found
    const { game, color } = found.data
    if (game.drawOffer === opposite(color)) {
      game.drawOffer = null
      this.events.state(game.id, toGameState(game, this.now()))
    }
    return ok(undefined)
  }

  /** Cancels a game that has not really started: still waiting, or before each side moved. */
  async abort(gameId: string, userId: string | null): Promise<Result> {
    const found = await this.seat(gameId, userId)
    if (!found.ok) return found
    const { game } = found.data
    if (game.status !== 'waiting' && !(game.status === 'started' && game.moves.length < 2)) {
      return fail('bad_request', 'Too late to abort; resign instead')
    }
    this.end(game, finish(game, 'aborted', null))
    return ok(undefined)
  }

  /** Stops all timers (server shutdown). Games stay saved in the database. */
  close(): Promise<void> {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    return Promise.all(this.saving.values()).then(() => undefined)
  }

  // -------------------------------------------------------------------------

  private async seat(
    gameId: string,
    userId: string | null,
    options: { started?: boolean } = {},
  ): Promise<Result<{ game: LiveGame; color: Color }>> {
    if (userId === null) return fail('unauthorized', 'Sign in or play as a guest first')
    const game = await this.load(gameId)
    if (!game) return fail('not_found', 'Game not found')
    this.settleFlag(game)
    const color: Color | null = game.whiteId === userId ? 'white' : game.blackId === userId ? 'black' : null
    if (color === null) return fail('unauthorized', 'You are not playing this game')
    if (game.status !== 'waiting' && game.status !== 'started') return fail('game_over', 'The game is over')
    if (options.started && game.status !== 'started') return fail('bad_request', 'The game has not started')
    return ok({ game, color })
  }

  private end(game: LiveGame, event: GameOverEvent): void {
    this.clearTimer(game.id)
    this.events.over(game.id, event)
    this.save(game, { endedAt: new Date(this.now()) })
    if (game.rated && game.status !== 'aborted') this.rate(game)
    this.addToExplorer(game)
    // Finished games are served from the database from now on.
    void this.saving.get(game.id)?.finally(() => this.live.delete(game.id))
  }

  /** Ends the game now if the side to move ran out of time while nobody was looking. */
  /** Updates the ratings after the final save, then sends the state with the changes. */
  private rate(game: LiveGame): void {
    const { whiteId, blackId } = game
    if (whiteId === null || blackId === null) return
    const previous = this.saving.get(game.id) ?? Promise.resolve()
    const next = previous
      .then(() => applyRatedGame(this.db, { id: game.id, whiteId, blackId, speed: game.speed, winner: game.winner }))
      .then((diff) => {
        game.ratingDiff = diff
        this.events.state(game.id, toGameState(game, this.now()))
      })
      .catch((error: unknown) => this.log.error({ err: error, gameId: game.id }, 'failed to update ratings'))
    this.saving.set(game.id, next)
  }

  /** Counts the finished game in the opening explorer, after its final save. */
  private addToExplorer(game: LiveGame): void {
    if (!countsInExplorer(game)) return
    const previous = this.saving.get(game.id) ?? Promise.resolve()
    const next = previous
      .then(() => addGameToExplorer(this.db, game))
      .then(() => undefined)
      .catch((error: unknown) => this.log.error({ err: error, gameId: game.id }, 'failed to add game to the explorer'))
    this.saving.set(game.id, next)
  }

  private settleFlag(game: LiveGame): void {
    const over = checkFlag(game, this.now())
    if (over) this.end(game, over)
  }

  private armTimer(game: LiveGame): void {
    this.clearTimer(game.id)
    if (game.status !== 'started' || game.moves.length < 2) return
    const left = remainingMs(game, sideToMove(game), this.now())
    const timer = setTimeout(() => {
      this.timers.delete(game.id)
      const over = checkFlag(game, this.now())
      if (over) this.end(game, over)
      else this.armTimer(game)
    }, Math.max(0, left) + 50)
    timer.unref()
    this.timers.set(game.id, timer)
  }

  private clearTimer(gameId: string): void {
    const timer = this.timers.get(gameId)
    if (timer) clearTimeout(timer)
    this.timers.delete(gameId)
  }

  private save(game: LiveGame, extra: Partial<typeof schema.games.$inferInsert> = {}): void {
    const values = {
      whiteId: game.whiteId,
      blackId: game.blackId,
      moves: [...game.moves],
      status: game.status,
      result: game.result,
      winner: game.winner,
      whiteMs: Math.round(game.whiteMs),
      blackMs: Math.round(game.blackMs),
      lastMoveAt: new Date(game.lastMoveAt),
      ...extra,
    }
    const previous = this.saving.get(game.id) ?? Promise.resolve()
    const next = previous
      .then(() => this.db.update(schema.games).set(values).where(eq(schema.games.id, game.id)))
      .then(() => undefined)
      .catch((error: unknown) => this.log.error({ err: error, gameId: game.id }, 'failed to save game'))
    this.saving.set(game.id, next)
  }

  private async load(gameId: string): Promise<LiveGame | null> {
    const cached = this.live.get(gameId)
    if (cached) return cached
    // Generated ids are alphanumeric; "-" allows the seed ids (seed-game-1).
    if (!/^[A-Za-z0-9-]{1,32}$/.test(gameId)) return null
    const row = await this.db.query.games.findFirst({ where: eq(schema.games.id, gameId) })
    if (!row) return null
    // Another request may have loaded it while we waited.
    const again = this.live.get(gameId)
    if (again) return again

    const chess = new Chess(row.initialFen)
    for (const uci of row.moves) {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
    }
    const players = await this.playerInfos([row.whiteId, row.blackId], row.speed)
    const initialMs = row.initialSeconds * 1000
    const game: LiveGame = {
      id: row.id,
      whiteId: row.whiteId,
      blackId: row.blackId,
      white: row.whiteId ? (players.get(row.whiteId) ?? null) : null,
      black: row.blackId ? (players.get(row.blackId) ?? null) : null,
      timeControl: { initialSeconds: row.initialSeconds, incrementSeconds: row.incrementSeconds },
      speed: row.speed,
      rated: row.rated,
      initialFen: row.initialFen ?? STANDARD_START_FEN,
      moves: [...row.moves],
      chess,
      status: row.status,
      result: row.result,
      winner: row.winner,
      drawOffer: null,
      whiteMs: row.whiteMs ?? initialMs,
      blackMs: row.blackMs ?? initialMs,
      lastMoveAt: (row.lastMoveAt ?? row.startedAt ?? row.createdAt).getTime(),
      whiteRating: row.whiteRating,
      blackRating: row.blackRating,
      ratingDiff:
        row.whiteRatingDiff !== null && row.blackRatingDiff !== null
          ? { white: row.whiteRatingDiff, black: row.blackRatingDiff }
          : null,
    }
    this.live.set(gameId, game)
    this.armTimer(game)
    return game
  }

  private async playerInfo(userId: string, speed: Speed): Promise<PlayerInfo | null> {
    return (await this.playerInfos([userId], speed)).get(userId) ?? null
  }

  /** Name and current rating (registered users only) of each player. */
  private async playerInfos(ids: (string | null)[], speed: Speed): Promise<Map<string, PlayerInfo>> {
    const wanted = ids.filter((id): id is string => id !== null)
    if (wanted.length === 0) return new Map()
    const rows = await this.db.select().from(schema.users).where(inArray(schema.users.id, wanted))
    const ratings = await loadRatings(
      this.db,
      rows.filter((u) => !u.isAnonymous).map((u) => u.id),
      speed,
    )
    return new Map(
      rows.map((u) => {
        const rating = ratings.get(u.id)
        const info: PlayerInfo = {
          id: u.id,
          username: u.isAnonymous ? u.name : (u.displayUsername ?? u.username ?? u.name),
          isGuest: u.isAnonymous,
          ...(rating ? { rating: Math.round(rating.rating), provisional: isProvisional(rating.deviation) } : {}),
        }
        return [u.id, info]
      }),
    )
  }
}
