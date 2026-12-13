import cors from '@fastify/cors'
import {
  type ChallengeEvent,
  type ChallengeRequest,
  type ClientToServerEvents,
  type ConfigResponse,
  type CreateGameRequest,
  type CreateGameResponse,
  type ErrorResponse,
  type ExplorerResponse,
  type AgeRequest,
  type AgeResponse,
  canChatPrivately,
  canTeach,
  isValidBirthYear,
  findLesson,
  TEACHER_BIO_MAX_LENGTH,
  TEACHER_BIO_MIN_LENGTH,
  type TeacherApplicationRequest,
  type TeacherApplicationResponse,
  teacherApplicationError,
  type TeachersResponse,
  type ClassesResponse,
  type ClassReviewRequest,
  type ClassReviewsResponse,
  type CreateClassRequest,
  type LessonProgress,
  type LessonProgressRequest,
  type LessonProgressResponse,
  STANDARD_START_FEN,
  type FriendshipResponse,
  type FriendsResponse,
  type BlocksResponse,
  REPORT_DETAILS_MAX_LENGTH,
  type ReportRequest,
  type GameState,
  type GamesResponse,
  type HealthResponse,
  isValidTimeControl,
  type MeResponse,
  MAX_PUZZLE_MOVES,
  type OAuthProvider,
  type PublicProfileResponse,
  type PuzzleAttemptRequest,
  type PuzzleAttemptResponse,
  type PuzzleResponse,
  type RatingsResponse,
  type ServerToClientEvents,
} from '@chessforall/shared'
import { validateFen } from 'chess.js'
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { Server } from 'socket.io'
import pkg from '../package.json' with { type: 'json' }
import { createAuth, type AppDb, type Auth } from './auth.ts'
import type { Config } from './config.ts'
import { GameService } from './games/service.ts'
import { Matchmaker } from './matchmaking/service.ts'
import { MemoryQueue, type MatchQueue } from './matchmaking/queue.ts'
import { gamePgn, listGames, MAX_PAGE } from './games/history.ts'
import { findMember, publicProfile } from './users/profile.ts'
import { friendshipStatus, listFriends, removeFriendship, requestFriendship } from './friends/store.ts'
import { block, createReport, eitherBlocked, hasBlocked, isReportReason, listBlocked, unblock } from './moderation/store.ts'
import { userRatings } from './ratings/store.ts'
import { explore } from './openings/store.ts'
import { listProgress, saveProgress } from './lessons/store.ts'
import { apply, getApplication, listTeachers, teacherReviews } from './teachers/store.ts'
import { ageGroupOf, loadAge, setBirthYear } from './users/age.ts'
import { liveKitGateway, type MediaGateway } from './classes/media.ts'
import {
  getPuzzle,
  loadPuzzleRating,
  nextPuzzle,
  recordAttempt,
  toPuzzle,
  toPuzzleRatingInfo,
} from './puzzles/store.ts'
import { DEFAULT_GLICKO } from './ratings/glicko2.ts'
import { gameRoom, registerGameHandlers, type SocketData } from './socket/games.ts'
import { registerSeekHandlers, userRoom } from './socket/matchmaking.ts'
import { registerChatHandlers } from './socket/chat.ts'
import { classRoom, registerClassHandlers } from './socket/classes.ts'
import { ClassroomService } from './classes/service.ts'
import { ChatService } from './chat/service.ts'
import {
  AUTH_SENSITIVE,
  HTTP_BODY_LIMIT,
  HTTP_LIMITS,
  RateLimiter,
  SOCKET_LIMIT,
  SOCKET_MAX_BYTES,
} from './security/rateLimit.ts'

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>

export interface App {
  http: FastifyInstance
  io: IoServer
  /** Null when the server runs without a database. */
  auth: Auth | null
  games: GameService | null
  matchmaker: Matchmaker | null
  matchQueue: MatchQueue
}

export interface AppDeps {
  db?: AppDb
  /** Matchmaking pools; in memory when not given. Closed with the app. */
  matchQueue?: MatchQueue
  /** Voice and video of the classes; built from config.livekit when not given (tests pass a fake). */
  media?: MediaGateway | null
}

export async function buildApp(config: Config, deps: AppDeps = {}): Promise<App> {
  const http = Fastify({
    trustProxy: config.trustProxy,
    bodyLimit: HTTP_BODY_LIMIT,
    logger: {
      level: config.logLevel,
      ...(config.prettyLogs ? { transport: { target: 'pino-pretty' } } : {}),
    },
  })

  await http.register(cors, { origin: config.corsOrigins, credentials: true })
  if (config.rateLimit) registerHttpLimits(http)

  http.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    version: pkg.version,
    uptimeSeconds: Math.round(process.uptime()),
  }))

  const auth = deps.db ? createAuth(config, deps.db) : null

  http.get('/api/config', async (): Promise<ConfigResponse> => {
    const providers = (['github', 'google'] as const).filter((p): p is OAuthProvider => config.oauth[p] !== null)
    return { accounts: { enabled: auth !== null, providers: auth ? providers : [] } }
  })
  if (auth && deps.db) {
    registerAuthRoutes(http, auth, deps.db)
  } else {
    http.log.warn('No database configured (DATABASE_URL): accounts are disabled')
  }

  const io: IoServer = new Server(http.server, {
    cors: { origin: config.corsOrigins, credentials: true },
    maxHttpBufferSize: SOCKET_MAX_BYTES,
  })
  if (config.rateLimit) {
    io.on('connection', (socket) => {
      const limiter = new RateLimiter(SOCKET_LIMIT.limit, SOCKET_LIMIT.windowMs)
      // Events over the limit are dropped; one that waits for an answer gets rate_limited.
      socket.use((packet, next) => {
        if (limiter.hit('socket') === 0) return next()
        const ack: unknown = packet.at(-1)
        if (typeof ack === 'function') ack({ ok: false, error: RATE_LIMITED.error })
      })
    })
  }

  const games =
    deps.db && auth
      ? new GameService(
          deps.db,
          {
            state: (id, state) => io.to(gameRoom(id)).emit('game:state', state),
            move: (id, event) => io.to(gameRoom(id)).emit('game:move', event),
            over: (id, event) => io.to(gameRoom(id)).emit('game:over', event),
            drawOffer: (id, by) => io.to(gameRoom(id)).emit('game:draw-offer', { gameId: id, by }),
          },
          http.log,
        )
      : null
  if (games && auth && deps.db) registerGameRoutes(http, auth, games, deps.db, config.publicUrl)
  if (auth && deps.db) registerPuzzleRoutes(http, auth, deps.db)
  if (deps.db) registerOpeningRoutes(http, deps.db)
  if (auth && deps.db) registerLessonRoutes(http, auth, deps.db)
  if (auth && deps.db) registerTeacherRoutes(http, auth, deps.db)

  const classes =
    auth && deps.db
      ? new ClassroomService({
          db: deps.db,
          media: deps.media !== undefined ? deps.media : config.livekit ? liveKitGateway(config.livekit) : null,
          warn: (message, error) => http.log.warn({ err: error }, message),
          broadcast: (classId, state) => io.to(classRoom(classId)).emit('class:state', state),
          evict: (classId, socketIds, reason) => {
            for (const id of socketIds) {
              const socket = io.sockets.sockets.get(id)
              if (!socket) continue
              void socket.leave(classRoom(classId))
              socket.emit('class:closed', { classId, reason })
            }
          },
        })
      : null
  if (classes && auth) registerClassRoutes(http, auth, classes)

  const queue = deps.matchQueue ?? new MemoryQueue()
  const connections = (userId: string) => io.sockets.adapter.rooms.get(userRoom(userId))?.size ?? 0
  if (games && auth && deps.db) {
    registerFriendRoutes(http, auth, deps.db, games, classes!, {
      isOnline: (userId) => connections(userId) > 0,
      challenge: (userId, event) => io.to(userRoom(userId)).emit('friend:challenge', event),
    })
  }

  const matchmaker = games
    ? new Matchmaker({
        queue,
        games,
        isOnline: (userId) => connections(userId) > 0,
        ...(deps.db ? { canPair: async (a: string, b: string) => !(await eitherBlocked(deps.db!, a, b)) } : {}),
        notify: (userId, event) => io.to(userRoom(userId)).emit('seek:matched', event),
        log: http.log,
      })
    : null

  const chat =
    games && deps.db
      ? new ChatService({
          db: deps.db,
          games,
          canChat: async (a, b) =>
            !(await eitherBlocked(deps.db!, a, b)) &&
            canChatPrivately(await ageGroupOf(deps.db!, a), await ageGroupOf(deps.db!, b)),
          notify: (userIds, message) => io.to(userIds.map(userRoom)).emit('chat:message', message),
        })
      : null

  // The session cookie comes with the WebSocket handshake (same origin through the Vite proxy).
  io.use(async (socket, next) => {
    socket.data.userId = null
    if (auth) {
      try {
        const session = await auth.api.getSession({ headers: headersFrom(socket.handshake.headers) })
        socket.data.userId = session?.user.id ?? null
      } catch (error) {
        http.log.warn({ err: error }, 'could not read the socket session')
      }
    }
    next()
  })
  io.on('connection', (socket) => {
    http.log.debug({ socketId: socket.id, userId: socket.data.userId }, 'socket connected')
    if (socket.data.userId !== null) void socket.join(userRoom(socket.data.userId))
    registerGameHandlers(socket, games)
    registerClassHandlers(socket, classes)
    registerSeekHandlers(socket, matchmaker, (userId) => connections(userId) === 0)
    registerChatHandlers(socket, chat)
  })

  http.addHook('onClose', async () => {
    await io.close()
    await games?.close()
    await queue.close()
  })

  return { http, io, auth, games, matchmaker, matchQueue: queue }
}

function registerGameRoutes(http: FastifyInstance, auth: Auth, games: GameService, db: AppDb, siteUrl: string) {
  const error = (code: string, message: string): ErrorResponse => ({ error: { code, message } })

  type PageQuery = { before?: string; limit?: string }
  const pageOf = (query: PageQuery) => {
    const before = query.before ? new Date(query.before) : null
    const limit = query.limit === undefined ? 20 : Number(query.limit)
    if ((before && Number.isNaN(before.getTime())) || !Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) return null
    return { before, limit }
  }

  http.get<{ Querystring: PageQuery }>('/api/me/games', async (request, reply): Promise<GamesResponse | ErrorResponse> => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    if (!session) return reply.status(401).send(error('unauthorized', 'Sign in first'))
    const page = pageOf(request.query)
    if (!page) return reply.status(400).send(error('bad_request', 'Invalid before or limit'))
    return listGames(db, session.user.id, page)
  })

  http.get<{ Params: { username: string } }>(
    '/api/users/:username',
    async (request, reply): Promise<PublicProfileResponse | ErrorResponse> => {
      const profile = await publicProfile(db, request.params.username)
      if (!profile) return reply.status(404).send(error('not_found', 'User not found'))
      const session = await auth.api.getSession({ headers: toHeaders(request) })
      const viewer = session && session.user.isAnonymous !== true ? session.user.id : null
      if (viewer && viewer !== profile.user.id) {
        profile.friendship = await friendshipStatus(db, viewer, profile.user.id)
        profile.blocked = await hasBlocked(db, viewer, profile.user.id)
      }
      return profile
    },
  )

  http.get<{ Params: { username: string }; Querystring: PageQuery }>(
    '/api/users/:username/games',
    async (request, reply): Promise<GamesResponse | ErrorResponse> => {
      const member = await findMember(db, request.params.username)
      if (!member) return reply.status(404).send(error('not_found', 'User not found'))
      const page = pageOf(request.query)
      if (!page) return reply.status(400).send(error('bad_request', 'Invalid before or limit'))
      return listGames(db, member.id, page)
    },
  )

  http.get<{ Params: { id: string } }>('/api/games/:id/pgn', async (request, reply) => {
    const pgn = await gamePgn(db, request.params.id, siteUrl)
    if (pgn === null) return reply.status(404).send(error('not_found', 'Game not found'))
    return reply
      .header('content-type', 'application/x-chess-pgn; charset=utf-8')
      .header('content-disposition', `attachment; filename="chessforall-${request.params.id}.pgn"`)
      .send(pgn)
  })

  http.post('/api/games', async (request, reply): Promise<CreateGameResponse | ErrorResponse> => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    if (!session) return reply.status(401).send(error('unauthorized', 'Sign in or play as a guest first'))
    const body = request.body as Partial<CreateGameRequest> | undefined
    const color = body?.color
    const timeControl = body?.timeControl
    if (
      !timeControl ||
      typeof timeControl !== 'object' ||
      !isValidTimeControl(timeControl) ||
      (color !== 'white' && color !== 'black' && color !== 'random')
    ) {
      return reply.status(400).send(error('bad_request', 'Invalid time control or color'))
    }
    const id = await games.create(session.user.id, {
      timeControl: { initialSeconds: timeControl.initialSeconds, incrementSeconds: timeControl.incrementSeconds },
      color,
    })
    return reply.status(201).send({ id })
  })

  http.get<{ Params: { id: string } }>('/api/games/:id', async (request, reply): Promise<GameState | ErrorResponse> => {
    const state = await games.getState(request.params.id)
    if (!state) return reply.status(404).send(error('not_found', 'Game not found'))
    return state
  })
}

function registerFriendRoutes(
  http: FastifyInstance,
  auth: Auth,
  db: AppDb,
  games: GameService,
  classes: ClassroomService,
  live: { isOnline: (userId: string) => boolean; challenge: (userId: string, event: ChallengeEvent) => void },
) {
  const error = (code: string, message: string): ErrorResponse => ({ error: { code, message } })

  /** The signed-in member; guests and visitors get 401 (friends need an account). */
  const memberOf = async (request: FastifyRequest) => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    if (!session || session.user.isAnonymous === true) return null
    return { id: session.user.id, username: session.user.displayUsername ?? session.user.username ?? session.user.name }
  }
  const needAccount = error('unauthorized', 'Create an account to have friends')

  /** The other member, or an error answer. */
  const otherOf = async (me: { id: string }, username: string) => {
    const other = await findMember(db, username)
    if (!other) return { fail: [404, error('not_found', 'User not found')] as const }
    if (other.id === me.id) return { fail: [400, error('bad_request', 'You cannot befriend yourself')] as const }
    return { other }
  }

  http.get('/api/friends', async (request, reply): Promise<FriendsResponse | ErrorResponse> => {
    const me = await memberOf(request)
    if (!me) return reply.status(401).send(needAccount)
    return listFriends(db, me.id, live.isOnline)
  })

  http.post<{ Params: { username: string } }>(
    '/api/friends/:username',
    async (request, reply): Promise<FriendshipResponse | ErrorResponse> => {
      const me = await memberOf(request)
      if (!me) return reply.status(401).send(needAccount)
      const found = await otherOf(me, request.params.username)
      if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
      // A block on either side: answer as if the member did not exist.
      if (await eitherBlocked(db, me.id, found.other.id)) return reply.status(404).send(error('not_found', 'User not found'))
      return { status: await requestFriendship(db, me.id, found.other.id) }
    },
  )

  http.delete<{ Params: { username: string } }>(
    '/api/friends/:username',
    async (request, reply): Promise<FriendshipResponse | ErrorResponse> => {
      const me = await memberOf(request)
      if (!me) return reply.status(401).send(needAccount)
      const found = await otherOf(me, request.params.username)
      if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
      await removeFriendship(db, me.id, found.other.id)
      return { status: 'none' }
    },
  )

  http.post<{ Params: { username: string } }>(
    '/api/friends/:username/challenge',
    async (request, reply): Promise<CreateGameResponse | ErrorResponse> => {
      const me = await memberOf(request)
      if (!me) return reply.status(401).send(needAccount)
      const found = await otherOf(me, request.params.username)
      if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
      const body = request.body as Partial<ChallengeRequest> | undefined
      const timeControl = body?.timeControl
      const color = body?.color
      if (
        !timeControl ||
        typeof timeControl !== 'object' ||
        !isValidTimeControl(timeControl) ||
        (color !== 'white' && color !== 'black' && color !== 'random')
      ) {
        return reply.status(400).send(error('bad_request', 'Invalid time control or color'))
      }
      if ((await friendshipStatus(db, me.id, found.other.id)) !== 'friends') {
        return reply.status(403).send(error('not_friends', 'You can only challenge friends'))
      }
      const tc = { initialSeconds: timeControl.initialSeconds, incrementSeconds: timeControl.incrementSeconds }
      const id = await games.create(me.id, { timeControl: tc, color })
      live.challenge(found.other.id, { gameId: id, from: { id: me.id, username: me.username }, timeControl: tc })
      return reply.status(201).send({ id })
    },
  )

  http.get('/api/blocks', async (request, reply): Promise<BlocksResponse | ErrorResponse> => {
    const me = await memberOf(request)
    if (!me) return reply.status(401).send(needAccount)
    return { blocked: await listBlocked(db, me.id) }
  })

  http.post<{ Params: { username: string } }>('/api/blocks/:username', async (request, reply) => {
    const me = await memberOf(request)
    if (!me) return reply.status(401).send(needAccount)
    const found = await otherOf(me, request.params.username)
    if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
    await block(db, me.id, found.other.id)
    return { blocked: true }
  })

  http.delete<{ Params: { username: string } }>('/api/blocks/:username', async (request, reply) => {
    const me = await memberOf(request)
    if (!me) return reply.status(401).send(needAccount)
    const found = await otherOf(me, request.params.username)
    if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
    await unblock(db, me.id, found.other.id)
    return { blocked: false }
  })

  http.post('/api/reports', async (request, reply) => {
    const me = await memberOf(request)
    if (!me) return reply.status(401).send(needAccount)
    const body = request.body as Partial<ReportRequest> | undefined
    const details = typeof body?.details === 'string' ? body.details.trim() : ''
    if (
      typeof body?.username !== 'string' ||
      !isReportReason(body.reason) ||
      (body.gameId !== undefined && typeof body.gameId !== 'string') ||
      (body.classId !== undefined && typeof body.classId !== 'string') ||
      details.length > REPORT_DETAILS_MAX_LENGTH
    ) {
      return reply.status(400).send(error('bad_request', 'Invalid report'))
    }
    const found = await otherOf(me, body.username)
    if (found.fail) return reply.status(found.fail[0]).send(found.fail[1])
    let gameId: string | null = null
    if (body.gameId) {
      const game = await games.getState(body.gameId)
      const players = [game?.white?.id, game?.black?.id]
      if (!game || !players.includes(found.other.id)) return reply.status(400).send(error('bad_request', 'The game is not of this player'))
      gameId = game.id
    }
    let classId: string | null = null
    if (body.classId) {
      if (!(await classes.tookPart(body.classId, found.other.id))) {
        return reply.status(400).send(error('bad_request', 'This member was not in that class'))
      }
      classId = body.classId
    }
    const report = await createReport(db, {
      reporterId: me.id,
      reportedId: found.other.id,
      gameId,
      classId,
      reason: body.reason,
      details,
    })
    if (!report) return reply.status(429).send(error('rate_limited', 'Too many reports today'))
    return reply.status(201).send(report)
  })
}

function registerClassRoutes(http: FastifyInstance, auth: Auth, classes: ClassroomService) {
  const userIdOf = async (request: FastifyRequest) =>
    (await auth.api.getSession({ headers: toHeaders(request) }))?.user.id ?? null
  const STATUS: Record<string, number> = {
    unauthorized: 401,
    forbidden: 403,
    removed: 403,
    not_invited: 403,
    needs_birth_year: 403,
    too_young: 403,
    open_only: 403,
    not_found: 404,
  }

  http.get('/api/classes', async (request): Promise<ClassesResponse> => ({ classes: await classes.list(await userIdOf(request)) }))

  http.post('/api/classes', async (request, reply) => {
    const result = await classes.create(await userIdOf(request), (request.body ?? {}) as Partial<CreateClassRequest>)
    if (!result.ok) return reply.status(STATUS[result.error.code] ?? 400).send({ error: result.error })
    return reply.status(201).send(result.data)
  })

  const answer = (reply: FastifyReply, result: { ok: true } | { ok: false; error: { code: string; message: string } }) =>
    result.ok ? reply.status(204).send() : reply.status(STATUS[result.error.code] ?? 400).send({ error: result.error })

  http.post<{ Params: { id: string } }>('/api/classes/:id/signup', async (request, reply) =>
    answer(reply, await classes.signUp(request.params.id, await userIdOf(request), true)),
  )
  http.delete<{ Params: { id: string } }>('/api/classes/:id/signup', async (request, reply) =>
    answer(reply, await classes.signUp(request.params.id, await userIdOf(request), false)),
  )
  http.post<{ Params: { id: string } }>('/api/classes/:id/start', async (request, reply) =>
    answer(reply, await classes.start(request.params.id, await userIdOf(request))),
  )
  http.post<{ Params: { id: string } }>('/api/classes/:id/review', async (request, reply) =>
    answer(reply, await classes.review(request.params.id, await userIdOf(request), (request.body ?? {}) as Partial<ClassReviewRequest>)),
  )
}

function registerTeacherRoutes(http: FastifyInstance, auth: Auth, db: AppDb) {
  const error = (code: string, message: string): ErrorResponse => ({ error: { code, message } })
  /** Only members (not guests) can teach. */
  const memberIdOf = async (request: FastifyRequest) => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    return session && session.user.isAnonymous !== true ? session.user.id : null
  }
  const needAccount = error('unauthorized', 'Create an account to teach')

  http.get('/api/teachers', async (): Promise<TeachersResponse> => ({ teachers: await listTeachers(db) }))

  http.get<{ Params: { username: string } }>(
    '/api/teachers/:username/reviews',
    async (request, reply): Promise<ClassReviewsResponse | ErrorResponse> => {
      const member = await findMember(db, request.params.username)
      if (!member) return reply.status(404).send(error('not_found', 'User not found'))
      return { reviews: await teacherReviews(db, member.id) }
    },
  )

  http.get('/api/me/age', async (request, reply): Promise<AgeResponse | ErrorResponse> => {
    const userId = await memberIdOf(request)
    if (!userId) return reply.status(401).send(error('unauthorized', 'Create an account first'))
    return loadAge(db, userId)
  })

  http.put<{ Body: AgeRequest }>('/api/me/age', async (request, reply): Promise<AgeResponse | ErrorResponse> => {
    const userId = await memberIdOf(request)
    if (!userId) return reply.status(401).send(error('unauthorized', 'Create an account first'))
    const birthYear = (request.body as Partial<AgeRequest> | undefined)?.birthYear
    if (!isValidBirthYear(birthYear)) return reply.status(400).send(error('bad_request', 'birthYear must be a year from 1900 to now'))
    if (!(await setBirthYear(db, userId, birthYear))) {
      return reply.status(409).send(error('already_set', 'The birth year is already set; ask the moderators to fix it'))
    }
    return loadAge(db, userId)
  })

  http.get('/api/teachers/application', async (request, reply): Promise<TeacherApplicationResponse | ErrorResponse> => {
    const userId = await memberIdOf(request)
    if (!userId) return reply.status(401).send(needAccount)
    return { application: await getApplication(db, userId) }
  })

  http.post<{ Body: TeacherApplicationRequest }>(
    '/api/teachers/application',
    async (request, reply): Promise<TeacherApplicationResponse | ErrorResponse> => {
      const userId = await memberIdOf(request)
      if (!userId) return reply.status(401).send(needAccount)
      const body = (request.body ?? {}) as Partial<TeacherApplicationRequest>
      const invalid = teacherApplicationError(body)
      if (invalid === 'bio') {
        return reply
          .status(400)
          .send(error('bad_request', `bio must have ${TEACHER_BIO_MIN_LENGTH} to ${TEACHER_BIO_MAX_LENGTH} characters`))
      }
      if (invalid === 'languages') return reply.status(400).send(error('bad_request', 'languages must list TEACHER_LANGUAGES'))
      const group = await ageGroupOf(db, userId)
      if (group === 'unknown') return reply.status(403).send(error('needs_birth_year', 'Tell your birth year first'))
      if (!canTeach(group)) return reply.status(403).send(error('adult_only', 'Only adults can teach'))
      const application = await apply(db, userId, { bio: body.bio!, languages: body.languages! })
      return reply.status(200).send({ application })
    },
  )
}

function registerLessonRoutes(http: FastifyInstance, auth: Auth, db: AppDb) {
  const error = (code: string, message: string): ErrorResponse => ({ error: { code, message } })
  const userIdOf = async (request: FastifyRequest) =>
    (await auth.api.getSession({ headers: toHeaders(request) }))?.user.id ?? null

  http.get('/api/lessons/progress', async (request, reply): Promise<LessonProgressResponse | ErrorResponse> => {
    const userId = await userIdOf(request)
    if (!userId) return reply.status(401).send(error('unauthorized', 'Sign in first'))
    return { progress: await listProgress(db, userId) }
  })

  http.put<{ Params: { id: string }; Body: LessonProgressRequest }>(
    '/api/lessons/:id/progress',
    async (request, reply): Promise<LessonProgress | ErrorResponse> => {
      const userId = await userIdOf(request)
      if (!userId) return reply.status(401).send(error('unauthorized', 'Sign in first'))
      const lesson = findLesson(request.params.id)
      if (!lesson) return reply.status(404).send(error('not_found', 'Lesson not found'))
      const step = (request.body as Partial<LessonProgressRequest> | undefined)?.step
      if (!Number.isInteger(step) || step! < 0 || step! > lesson.steps.length) {
        return reply.status(400).send(error('bad_request', `step must be a whole number from 0 to ${lesson.steps.length}`))
      }
      return saveProgress(db, userId, lesson.id, step!)
    },
  )
}

function registerOpeningRoutes(http: FastifyInstance, db: AppDb) {
  http.get<{ Querystring: { fen?: string } }>(
    '/api/openings',
    async (request, reply): Promise<ExplorerResponse | ErrorResponse> => {
      const fen = request.query.fen ?? STANDARD_START_FEN
      if (fen.length > 100 || !validateFen(fen).ok) {
        return reply.status(400).send({ error: { code: 'bad_request', message: 'Invalid FEN' } })
      }
      // Same answer for everyone and changes slowly: let browsers keep it a minute.
      reply.header('cache-control', 'public, max-age=60')
      return explore(db, fen)
    },
  )
}

function registerPuzzleRoutes(http: FastifyInstance, auth: Auth, db: AppDb) {
  const error = (code: string, message: string): ErrorResponse => ({ error: { code, message } })

  /** The signed-in user (guests included), or null for visitors without a session. */
  const userOf = async (request: FastifyRequest) => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    return session ? { id: session.user.id, isGuest: session.user.isAnonymous === true } : null
  }
  const ratingOf = async (user: { id: string; isGuest: boolean } | null) => {
    if (!user || user.isGuest) return null
    return (await loadPuzzleRating(db, user.id)) ?? { ...DEFAULT_GLICKO, attempts: 0 }
  }

  http.get('/api/puzzles/next', async (request, reply): Promise<PuzzleResponse | ErrorResponse> => {
    const user = await userOf(request)
    const rating = await ratingOf(user)
    const puzzle = await nextPuzzle(db, rating?.rating ?? DEFAULT_GLICKO.rating, user?.id ?? null)
    if (!puzzle) return reply.status(404).send(error('no_puzzles', 'No puzzles yet: run pnpm db:puzzles'))
    return { puzzle, rating: rating ? toPuzzleRatingInfo(rating) : null }
  })

  http.get<{ Params: { id: string } }>('/api/puzzles/:id', async (request, reply): Promise<PuzzleResponse | ErrorResponse> => {
    const puzzle = await getPuzzle(db, request.params.id)
    if (!puzzle) return reply.status(404).send(error('not_found', 'Puzzle not found'))
    const rating = await ratingOf(await userOf(request))
    return { puzzle: toPuzzle(puzzle), rating: rating ? toPuzzleRatingInfo(rating) : null }
  })

  http.post<{ Params: { id: string } }>(
    '/api/puzzles/:id/attempt',
    async (request, reply): Promise<PuzzleAttemptResponse | ErrorResponse> => {
      const moves = (request.body as Partial<PuzzleAttemptRequest> | undefined)?.moves
      if (
        !Array.isArray(moves) ||
        moves.length > MAX_PUZZLE_MOVES ||
        !moves.every((m) => typeof m === 'string' && m.length <= 5)
      ) {
        return reply.status(400).send(error('bad_request', 'moves must be a list of UCI moves'))
      }
      const puzzle = await getPuzzle(db, request.params.id)
      if (!puzzle) return reply.status(404).send(error('not_found', 'Puzzle not found'))
      return recordAttempt(db, await userOf(request), puzzle, moves)
    },
  )
}

function registerAuthRoutes(http: FastifyInstance, auth: Auth, db: AppDb) {
  // Better Auth speaks the Fetch API: turn the Fastify request into a Request and back.
  http.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    async handler(request, reply) {
      const response = await auth.handler(toFetchRequest(request))
      reply.status(response.status)
      response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') reply.header(key, value)
      })
      const cookies = response.headers.getSetCookie()
      if (cookies.length > 0) reply.header('set-cookie', cookies)
      return reply.send(response.body ? await response.text() : null)
    },
  })

  http.get('/api/me', async (request): Promise<MeResponse> => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    if (!session) return { user: null }
    const { user } = session
    const isGuest = user.isAnonymous === true
    return {
      user: {
        id: user.id,
        username: isGuest ? null : (user.displayUsername ?? user.username ?? null),
        displayName: isGuest ? user.name : (user.displayUsername ?? user.username ?? user.name),
        isGuest,
      },
    }
  })

  http.get('/api/me/ratings', async (request, reply): Promise<RatingsResponse | ErrorResponse> => {
    const session = await auth.api.getSession({ headers: toHeaders(request) })
    if (!session) return reply.status(401).send({ error: { code: 'unauthorized', message: 'Sign in first' } })
    const puzzle = await loadPuzzleRating(db, session.user.id)
    return { ratings: await userRatings(db, session.user.id), puzzle: puzzle ? toPuzzleRatingInfo(puzzle) : null }
  })
}

function toHeaders(request: FastifyRequest): Headers {
  return headersFrom(request.headers)
}

function headersFrom(source: Record<string, string | string[] | undefined>): Headers {
  const headers = new Headers()
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue
    for (const v of Array.isArray(value) ? value : [value]) headers.append(key, v)
  }
  return headers
}

const RATE_LIMITED: ErrorResponse = { error: { code: 'rate_limited', message: 'Too many requests, try again soon' } }

/** Per-IP limits on /api: a general one and a strict one for sign-in and sign-up. */
function registerHttpLimits(http: FastifyInstance) {
  const api = new RateLimiter(HTTP_LIMITS.api.limit, HTTP_LIMITS.api.windowMs)
  const auth = new RateLimiter(HTTP_LIMITS.auth.limit, HTTP_LIMITS.auth.windowMs)
  http.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? ''
    if (!path.startsWith('/api/')) return
    let waitMs = api.hit(request.ip)
    if (!waitMs && request.method === 'POST' && AUTH_SENSITIVE.test(path)) waitMs = auth.hit(request.ip)
    if (!waitMs) return
    return reply.status(429).header('retry-after', Math.ceil(waitMs / 1000)).send(RATE_LIMITED)
  })
}

function toFetchRequest(request: FastifyRequest): Request {
  const url = new URL(request.url, `${request.protocol}://${request.host}`)
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.body !== undefined
  return new Request(url, {
    method: request.method,
    headers: toHeaders(request),
    ...(hasBody ? { body: typeof request.body === 'string' ? request.body : JSON.stringify(request.body) } : {}),
  })
}
