export interface Config {
  host: string
  port: number
  /** Origins allowed to call the API and open WebSocket connections. */
  corsOrigins: string[]
  /** PostgreSQL connection string; optional until the server uses the database (C1.3). */
  databaseUrl: string | undefined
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
  return {
    host: env.HOST ?? (isProduction ? '0.0.0.0' : '127.0.0.1'),
    port,
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    databaseUrl: env.DATABASE_URL || undefined,
    logLevel: env.LOG_LEVEL ?? 'info',
    prettyLogs: !isProduction && env.LOG_PRETTY !== 'false',
  }
}
