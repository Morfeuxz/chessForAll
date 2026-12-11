import type { AddressInfo } from 'node:net'
import type { ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { io as connect, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp, type App } from '../app.ts'
import { loadConfig } from '../config.ts'
import { HTTP_BODY_LIMIT, HTTP_LIMITS, RateLimiter, SOCKET_LIMIT } from './rateLimit.ts'

describe('RateLimiter', () => {
  it('allows the limit in each window and says how long to wait', () => {
    let now = 0
    const limiter = new RateLimiter(2, 1000, () => now)
    expect(limiter.hit('a')).toBe(0)
    expect(limiter.hit('a')).toBe(0)
    now = 400
    expect(limiter.hit('a')).toBe(600)
    expect(limiter.hit('b')).toBe(0)
    now = 1000
    expect(limiter.hit('a')).toBe(0)
  })
})

describe('limits in the app', () => {
  let app: App
  let baseUrl: string

  beforeAll(async () => {
    app = await buildApp({ ...loadConfig({}), rateLimit: true, logLevel: 'silent', prettyLogs: false })
    await app.http.listen({ host: '127.0.0.1', port: 0 })
    const { port } = app.http.server.address() as AddressInfo
    baseUrl = `http://127.0.0.1:${port}`
  })

  afterAll(async () => {
    await app.http.close()
  })

  it('answers 429 after too many sign-in attempts from one IP', async () => {
    const attempt = () =>
      app.http.inject({ method: 'POST', url: '/api/auth/sign-in/email', remoteAddress: '10.0.0.1', payload: {} })
    for (let i = 0; i < HTTP_LIMITS.auth.limit; i++) expect((await attempt()).statusCode).not.toBe(429)
    const blocked = await attempt()
    expect(blocked.statusCode).toBe(429)
    expect(blocked.headers['retry-after']).toBeDefined()
    expect(blocked.json()).toMatchObject({ error: { code: 'rate_limited' } })
    // Other IPs and other routes are not affected.
    const other = await app.http.inject({ method: 'GET', url: '/api/config', remoteAddress: '10.0.0.2' })
    expect(other.statusCode).toBe(200)
    const sameIpOtherRoute = await app.http.inject({ method: 'GET', url: '/api/config', remoteAddress: '10.0.0.1' })
    expect(sameIpOtherRoute.statusCode).toBe(200)
  })

  it('does not limit /health', async () => {
    for (let i = 0; i < HTTP_LIMITS.api.limit + 5; i++) {
      const response = await app.http.inject({ method: 'GET', url: '/health', remoteAddress: '10.0.0.3' })
      expect(response.statusCode).toBe(200)
    }
  })

  it('refuses bodies over the size limit', async () => {
    const response = await app.http.inject({
      method: 'POST',
      url: '/api/reports',
      remoteAddress: '10.0.0.4',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ details: 'x'.repeat(HTTP_BODY_LIMIT) }),
    })
    expect(response.statusCode).toBe(413)
  })

  it('answers rate_limited to a socket that sends too many events', async () => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(baseUrl, {
      transports: ['websocket'],
    })
    try {
      const answers = await Promise.all(
        Array.from({ length: SOCKET_LIMIT.limit + 1 }, () =>
          socket.timeout(2000).emitWithAck('game:join', { gameId: 'nope' }),
        ),
      )
      expect(answers.slice(0, SOCKET_LIMIT.limit).every((a) => !a.ok && a.error.code === 'not_found')).toBe(true)
      expect(answers.at(-1)).toMatchObject({ ok: false, error: { code: 'rate_limited' } })
    } finally {
      socket.disconnect()
    }
  })
})
