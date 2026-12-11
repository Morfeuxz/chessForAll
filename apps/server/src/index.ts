import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createDb } from './db/client.ts'
import { databaseErrorMessage, runMigrationsWhenReady } from './db/migrations.ts'
import { loadRootEnv } from './env.ts'
import { connectRedisQueue } from './matchmaking/redisQueue.ts'
import { importStarterPuzzles } from './puzzles/import.ts'
import { backfillExplorer } from './openings/store.ts'

loadRootEnv()

let config: ReturnType<typeof loadConfig>
try {
  config = loadConfig()
} catch (error) {
  // A clear message instead of a stack trace: these are settings to fix, not bugs.
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
const database = config.databaseUrl && (await prepareDatabase(config.databaseUrl)) ? createDb(config.databaseUrl) : null
// The starter puzzles are always there; the Lichess ones come from `pnpm db:puzzles --lichess`.
if (database) await importStarterPuzzles(database.db)
const matchQueue = config.redisUrl ? await openMatchQueue(config.redisUrl) : undefined
const { http } = await buildApp(config, {
  ...(database ? { db: database.db } : {}),
  ...(matchQueue ? { matchQueue } : {}),
})
if (!config.redisUrl) http.log.info('No REDIS_URL: matchmaking pools live in memory')
else if (!matchQueue) http.log.warn(`Redis is not reachable at ${config.redisUrl}: matchmaking pools live in memory`)

// Games finished before the explorer existed (or while it failed) are counted in the background.
if (database) {
  backfillExplorer(database.db)
    .then((added) => added > 0 && http.log.info(`Opening explorer: ${added} games added`))
    .catch((error: unknown) => http.log.error({ err: error }, 'failed to fill the opening explorer'))
}

http.addHook('onClose', async () => {
  await database?.close()
})

/** Applies pending migrations; without a reachable database the server starts without accounts. */
async function prepareDatabase(url: string): Promise<boolean> {
  console.log(`Connecting to the database at ${url.replace(/\/\/[^@/]*@/, '//***@')}...`)
  try {
    await runMigrationsWhenReady(url, {
      onWait: (reason, attempt) => console.warn(`Database not ready (${reason}); retrying (attempt ${attempt}, up to 30 s)...`),
    })
    console.log('Database ready, migrations applied.')
    return true
  } catch (error) {
    const reason = databaseErrorMessage(error)
    if (config.isProduction) throw error
    console.error(
      `\nCould not use the database in DATABASE_URL (${reason}).\n` +
        'Starting without accounts and online games. See "Rodando localmente" in the README.\n',
    )
    return false
  }
}

async function openMatchQueue(url: string) {
  try {
    const queue = await connectRedisQueue(url, { onError: (error) => console.error('redis:', error) })
    // One server process for now: whoever waited before a restart is no longer connected.
    await queue.clear()
    return queue
  } catch {
    return undefined
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    http.log.info(`${signal} received, shutting down`)
    void http.close().then(() => process.exit(0))
  })
}

try {
  await http.listen({ host: config.host, port: config.port })
} catch (error) {
  http.log.error(error)
  process.exit(1)
}
