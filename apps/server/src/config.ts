export interface OAuthApp {
  clientId: string
  clientSecret: string
}

const DEV_AUTH_SECRET = 'dev-only-secret-change-me-dev-only-secret'

export interface Config {
  isProduction: boolean
  host: string
  port: number
  /** Origins allowed to call the API and open WebSocket connections. */
  corsOrigins: string[]
  /** PostgreSQL connection string. Without it the server runs without accounts. */
  databaseUrl: string | undefined
  /** Redis connection string for the matchmaking pools. Without it they live in memory. */
  redisUrl: string | undefined
  /**
   * URL where browsers reach this API, used in auth callbacks. In development the
   * frontend proxies /api, so it defaults to the frontend origin.
   */
  publicUrl: string
  /** Secret that signs session cookies. Required in production. */
  authSecret: string
  /** OAuth apps; a provider is enabled only when both its id and secret are set. */
  oauth: { github: OAuthApp | null; google: OAuthApp | null }
  /** Behind a reverse proxy (Caddy in production): trust its X-Forwarded-* headers. */
  trustProxy: boolean
  logLevel: string
  /** Pretty, human-readable logs (development only). */
  prettyLogs: boolean
}

type Env = Record<string, string | undefined>

export function loadConfig(env: Env = process.env): Config {
  const isProduction = env.NODE_ENV === 'production'
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`)
  }
  const authSecret = env.BETTER_AUTH_SECRET ?? (isProduction ? undefined : DEV_AUTH_SECRET)
  if (!authSecret || authSecret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be set to at least 32 characters (e.g. openssl rand -base64 32)')
  }
  const corsOrigins = (env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  return {
    isProduction,
    host: env.HOST ?? (isProduction ? '0.0.0.0' : '127.0.0.1'),
    port,
    corsOrigins,
    databaseUrl: env.DATABASE_URL || undefined,
    redisUrl: env.REDIS_URL || undefined,
    publicUrl: env.PUBLIC_URL ?? corsOrigins[0] ?? `http://localhost:${port}`,
    authSecret,
    oauth: {
      github: oauthApp(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
      google: oauthApp(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    },
    trustProxy: env.TRUST_PROXY === 'true',
    logLevel: env.LOG_LEVEL ?? 'info',
    prettyLogs: !isProduction && env.LOG_PRETTY !== 'false',
  }
}

function oauthApp(clientId: string | undefined, clientSecret: string | undefined): OAuthApp | null {
  return clientId && clientSecret ? { clientId, clientSecret } : null
}
