import cors from '@fastify/cors'
import type { ClientToServerEvents, HealthResponse, ServerToClientEvents } from '@chessforall/shared'
import Fastify, { type FastifyInstance } from 'fastify'
import { Server } from 'socket.io'
import pkg from '../package.json' with { type: 'json' }
import type { Config } from './config.ts'
import { registerGameHandlers } from './socket/games.ts'

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents>

export interface App {
  http: FastifyInstance
  io: IoServer
}

export async function buildApp(config: Config): Promise<App> {
  const http = Fastify({
    logger: {
      level: config.logLevel,
      ...(config.prettyLogs ? { transport: { target: 'pino-pretty' } } : {}),
    },
  })

  await http.register(cors, { origin: config.corsOrigins })

  http.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    version: pkg.version,
    uptimeSeconds: Math.round(process.uptime()),
  }))

  const io: IoServer = new Server(http.server, {
    cors: { origin: config.corsOrigins },
  })
  io.on('connection', (socket) => {
    http.log.debug({ socketId: socket.id }, 'socket connected')
    registerGameHandlers(socket)
  })

  http.addHook('onClose', async () => {
    await io.close()
  })

  return { http, io }
}
