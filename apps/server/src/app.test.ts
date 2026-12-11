import type { AddressInfo } from 'node:net'
import type { ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp, type App } from './app.ts'
import { loadConfig } from './config.ts'

let app: App
let baseUrl: string

beforeAll(async () => {
  app = await buildApp({ ...loadConfig({}), port: 0, logLevel: 'silent', prettyLogs: false })
  await app.http.listen({ host: '127.0.0.1', port: 0 })
  const { port } = app.http.server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await app.http.close()
})

describe('GET /health', () => {
  it('answers ok with the version', async () => {
    const response = await app.http.inject({ method: 'GET', url: '/health' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ status: 'ok', version: expect.any(String) })
  })
})

describe('socket game:join', () => {
  it('answers not_found until online games exist', async () => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(baseUrl, {
      transports: ['websocket'],
    })
    try {
      const response = await socket.timeout(2000).emitWithAck('game:join', { gameId: 'nope' })
      expect(response).toEqual({ ok: false, error: { code: 'not_found', message: 'Game not found' } })
    } finally {
      socket.disconnect()
    }
  })
})
