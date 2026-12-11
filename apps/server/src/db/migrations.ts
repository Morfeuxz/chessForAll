import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

/** apps/server/drizzle as a file path (fileURLToPath also works on Windows, unlike URL.pathname). */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url))

/** Longest a single attempt may take before it counts as failed. */
const ATTEMPT_TIMEOUT_MS = 20_000

/** Applies the pending SQL migrations. Throws when the database cannot be reached. */
export async function runMigrations(databaseUrl: string): Promise<void> {
  // connect_timeout (seconds) keeps a port that accepts but never answers from hanging startup.
  const client = postgres(databaseUrl, { max: 1, onnotice: () => {}, connect_timeout: 5 })
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`no answer from the database after ${ATTEMPT_TIMEOUT_MS / 1000} s`)),
          ATTEMPT_TIMEOUT_MS,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
    await client.end({ timeout: 1 }).catch(() => {})
  }
}

/** The useful part of a database error (drizzle wraps the driver's error in `cause`). */
export function databaseErrorMessage(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
  // Node reports a refused connection to every address of "localhost" as an AggregateError with no message.
  if (cause instanceof AggregateError && cause.errors.length > 0) {
    return [...new Set(cause.errors.map((e: unknown) => databaseErrorMessage(e)))].join('; ')
  }
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: unknown }).code
    return cause.message || (typeof code === 'string' ? code : cause.name)
  }
  return String(cause)
}

/** The database is not up yet (still starting, or the container is booting). */
export function isNotReady(error: unknown): boolean {
  const message = databaseErrorMessage(error)
  return /ECONNREFUSED|ECONNRESET|CONNECT_TIMEOUT|no answer from the database|starting up|57P03/.test(message)
}

/** Runs the migrations, waiting up to `waitMs` for a database that is still starting. */
export async function runMigrationsWhenReady(
  databaseUrl: string,
  { waitMs = 30_000, onWait }: { waitMs?: number; onWait?: (reason: string, attempt: number) => void } = {},
): Promise<void> {
  const deadline = Date.now() + waitMs
  for (let attempt = 1; ; attempt++) {
    try {
      await runMigrations(databaseUrl)
      return
    } catch (error) {
      if (!isNotReady(error) || Date.now() >= deadline) throw error
      onWait?.(databaseErrorMessage(error), attempt)
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  }
}
