import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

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
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGINS: 'https://a.example, https://b.example',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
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

  it('rejects an invalid port', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT')
  })
})
