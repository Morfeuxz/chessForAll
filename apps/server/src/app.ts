import cors from '@fastify/cors'
import type {
  ClientToServerEvents,
  ConfigResponse,
  HealthResponse,
  MeResponse,
  OAuthProvider,
  ServerToClientEvents,
} from '@chessforall/shared'
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import { Server } from 'socket.io'
import pkg from '../package.json' with { type: 'json' }
import { createAuth, type AppDb, type Auth } from './auth.ts'
import type { Config } from './config.ts'
import { registerGameHandlers } from './socket/games.ts'

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents>

export interface App {
  http: FastifyInstance
  io: IoServer
  /** Null when the server runs without a database. */
  auth: Auth | null
}

export interface AppDeps {
  db?: AppDb
}

export async function buildApp(config: Config, deps: AppDeps = {}): Promise<App> {
  const http = Fastify({
    logger: {
      level: config.logLevel,
      ...(config.prettyLogs ? { transport: { target: 'pino-pretty' } } : {}),
    },
  })

  await http.register(cors, { origin: config.corsOrigins, credentials: true })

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
  if (auth) {
    registerAuthRoutes(http, auth)
  } else {
    http.log.warn('No database configured (DATABASE_URL): accounts are disabled')
  }

  const io: IoServer = new Server(http.server, {
    cors: { origin: config.corsOrigins, credentials: true },
  })
  io.on('connection', (socket) => {
    http.log.debug({ socketId: socket.id }, 'socket connected')
    registerGameHandlers(socket)
  })

  http.addHook('onClose', async () => {
    await io.close()
  })

  return { http, io, auth }
}

function registerAuthRoutes(http: FastifyInstance, auth: Auth) {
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
}

function toHeaders(request: FastifyRequest): Headers {
  const headers = new Headers()
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined) continue
    for (const v of Array.isArray(value) ? value : [value]) headers.append(key, v)
  }
  return headers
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
