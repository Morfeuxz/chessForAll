import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

/** A production environment that passes every check. */
const production = {
  NODE_ENV: 'production',
  BETTER_AUTH_SECRET: 'q3J8vL0pZ2mW7rT5yU1iO9aS4dF6gH8k',
  DATABASE_URL: 'postgres://chessforall:9f2c4e7a1b3d5f8e0a6c2b4d@postgres:5432/chessforall',
  REDIS_URL: 'redis://:7d1e9b3f5a2c8e4b6f0a1d3c@redis:6379',
  PUBLIC_URL: 'https://xadrez.org',
  CORS_ORIGINS: 'https://xadrez.org',
}

describe('loadConfig', () => {
  it('has development defaults', () => {
    expect(loadConfig({})).toMatchObject({
      isProduction: false,
      host: '127.0.0.1',
      port: 3000,
      corsOrigins: ['http://localhost:5173'],
      databaseUrl: undefined,
      publicUrl: 'http://localhost:5173',
      oauth: { github: null, google: null },
      logLevel: 'info',
      prettyLogs: true,
      trustProxy: false,
    })
  })

  it('reads production settings', () => {
    const config = loadConfig({
      ...production,
      PORT: '8080',
      CORS_ORIGINS: 'https://a.example, https://b.example',
      GITHUB_CLIENT_ID: 'id',
      GITHUB_CLIENT_SECRET: 'secret',
      TRUST_PROXY: 'true',
    })
    expect(config.host).toBe('0.0.0.0')
    expect(config.trustProxy).toBe(true)
    expect(config.port).toBe(8080)
    expect(config.corsOrigins).toEqual(['https://a.example', 'https://b.example'])
    expect(config.prettyLogs).toBe(false)
    expect(config.oauth).toEqual({ github: { clientId: 'id', clientSecret: 'secret' }, google: null })
  })

  it('requires a real auth secret in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow('BETTER_AUTH_SECRET')
    expect(() => loadConfig({ NODE_ENV: 'production', BETTER_AUTH_SECRET: 'short' })).toThrow('BETTER_AUTH_SECRET')
  })

  it('refuses development values in production, listing every problem', () => {
    const unsafe = (overrides: Record<string, string | undefined>) => () => loadConfig({ ...production, ...overrides })
    expect(unsafe({ BETTER_AUTH_SECRET: 'dev-only-secret-change-me-dev-only-secret' })).toThrow('BETTER_AUTH_SECRET')
    expect(unsafe({ DATABASE_URL: undefined })).toThrow('DATABASE_URL must be set')
    expect(unsafe({ DATABASE_URL: 'postgres://chessforall:chessforall@db:5432/chessforall' })).toThrow('strong password')
    expect(unsafe({ DATABASE_URL: 'postgres://postgres:9f2c4e7a1b3d5f8e0a6c2b4d@db:5432/x' })).toThrow('superuser')
    expect(unsafe({ REDIS_URL: 'redis://redis:6379' })).toThrow('REDIS_URL')
    expect(unsafe({ PUBLIC_URL: 'http://xadrez.org' })).toThrow('PUBLIC_URL')
    expect(unsafe({ CORS_ORIGINS: '*' })).toThrow('CORS_ORIGINS')
    expect(loadConfig({ ...production, REDIS_URL: undefined }).redisUrl).toBeUndefined()
    try {
      loadConfig({ ...production, PUBLIC_URL: 'http://a', REDIS_URL: 'redis://r' })
    } catch (error) {
      expect(String(error)).toMatch(/REDIS_URL[\s\S]*PUBLIC_URL/)
    }
  })

  it('turns LiveKit on only with LIVEKIT_URL, key and secret', () => {
    expect(loadConfig({}).livekit).toBeNull()
    expect(() => loadConfig({ LIVEKIT_URL: 'http://127.0.0.1:7880' })).toThrow('LIVEKIT_API_KEY')
    expect(loadConfig({ LIVEKIT_URL: 'http://127.0.0.1:7880', LIVEKIT_API_KEY: 'devkey', LIVEKIT_API_SECRET: 'secret' }).livekit).toEqual({
      url: 'http://127.0.0.1:7880',
      publicUrl: '',
      apiKey: 'devkey',
      apiSecret: 'secret',
    })
    const unsafe = (secret: string, publicUrl?: string) => () =>
      loadConfig({ ...production, LIVEKIT_URL: 'http://livekit:7880', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: secret, LIVEKIT_PUBLIC_URL: publicUrl })
    expect(unsafe('secret')).toThrow('LIVEKIT_API_SECRET')
    expect(unsafe('Zq8v1Lr0Kp2Wm7Xc4Nb9Td6Yh3Gf5Js1Aa')).not.toThrow()
    expect(unsafe('Zq8v1Lr0Kp2Wm7Xc4Nb9Td6Yh3Gf5Js1Aa', 'ws://x')).toThrow('LIVEKIT_PUBLIC_URL')
  })

  it('rejects an invalid port', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT')
  })
})
