import type { LiveKitConfig } from './classes/media.ts'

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
  /** Self-hosted LiveKit for the classes' voice and video; null turns them off. */
  livekit: LiveKitConfig | null
  /** Request limits per IP and per socket (always on in production). */
  rateLimit: boolean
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
  if (isProduction) checkProduction(env, authSecret, corsOrigins)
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
    livekit: liveKit(env),
    rateLimit: isProduction || env.RATE_LIMIT === 'on',
    logLevel: env.LOG_LEVEL ?? 'info',
    prettyLogs: !isProduction && env.LOG_PRETTY !== 'false',
  }
}

/** Words that mark a value copied from an example file. */
const PLACEHOLDER = /change-?me|dev-only|example|exemplo|password|senha|secret|^x+$/i
/** Passwords from the development files (docker-compose.yml, .env.example). */
const DEV_PASSWORDS = new Set(['chessforall', 'postgres', 'redis', 'admin', '123456'])

/**
 * Refuses to start in production with settings that are only safe on a
 * developer's machine: example secrets, development passwords, plain HTTP.
 * Lists every problem at once.
 */
function checkProduction(env: Env, authSecret: string, corsOrigins: string[]): void {
  const problems: string[] = []
  if (authSecret === DEV_AUTH_SECRET || PLACEHOLDER.test(authSecret)) {
    problems.push('BETTER_AUTH_SECRET looks like an example value: generate one with openssl rand -base64 32')
  }

  const database = parseUrl(env.DATABASE_URL)
  if (!database) problems.push('DATABASE_URL must be set (postgres://user:password@host:5432/database)')
  else {
    const password = decodeURIComponent(database.password)
    if (password.length < 16 || DEV_PASSWORDS.has(password) || PLACEHOLDER.test(password)) {
      problems.push('DATABASE_URL needs a strong password (16+ characters, e.g. openssl rand -hex 24)')
    }
    if (['postgres', 'root'].includes(decodeURIComponent(database.username))) {
      problems.push('DATABASE_URL must not use the superuser: use the application role (see docs/seguranca.md)')
    }
  }

  if (env.REDIS_URL) {
    const redis = parseUrl(env.REDIS_URL)
    const password = redis ? decodeURIComponent(redis.password) : ''
    if (password.length < 16 || DEV_PASSWORDS.has(password) || PLACEHOLDER.test(password)) {
      problems.push('REDIS_URL needs a strong password (redis://:password@host:6379, 16+ characters)')
    }
  }

  const publicUrl = env.PUBLIC_URL ?? corsOrigins[0] ?? ''
  if (!publicUrl.startsWith('https://')) problems.push('PUBLIC_URL must start with https://')
  if (corsOrigins.length === 0 || corsOrigins.some((origin) => origin === '*' || !origin.startsWith('https://'))) {
    problems.push('CORS_ORIGINS must list https:// origins (no "*")')
  }

  if (env.LIVEKIT_URL) {
    const secret = env.LIVEKIT_API_SECRET ?? ''
    if (secret.length < 32 || secret === DEV_LIVEKIT_SECRET || PLACEHOLDER.test(secret)) {
      problems.push('LIVEKIT_API_SECRET needs 32+ random characters (openssl rand -base64 32)')
    }
    if (env.LIVEKIT_PUBLIC_URL && !env.LIVEKIT_PUBLIC_URL.startsWith('wss://')) problems.push('LIVEKIT_PUBLIC_URL must start with wss://')
  }

  if (problems.length > 0) {
    throw new Error(`Unsafe production settings:\n- ${problems.join('\n- ')}`)
  }
}

function parseUrl(value: string | undefined): URL | null {
  if (!value) return null
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** Key pair of LiveKit's development mode (livekit-server --dev). */
const DEV_LIVEKIT_SECRET = 'secret'

/** LiveKit is on when LIVEKIT_URL is set; key and secret are then required. */
function liveKit(env: Env): LiveKitConfig | null {
  if (!env.LIVEKIT_URL) return null
  if (!env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) throw new Error('LIVEKIT_URL needs LIVEKIT_API_KEY and LIVEKIT_API_SECRET')
  return {
    url: env.LIVEKIT_URL,
    publicUrl: env.LIVEKIT_PUBLIC_URL ?? '',
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
  }
}

function oauthApp(clientId: string | undefined, clientSecret: string | undefined): OAuthApp | null {
  return clientId && clientSecret ? { clientId, clientSecret } : null
}
