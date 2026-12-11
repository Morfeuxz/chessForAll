import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createDb } from './db/client.ts'
import { loadRootEnv } from './env.ts'
import { connectRedisQueue } from './matchmaking/redisQueue.ts'

loadRootEnv()

const config = loadConfig()
const database = config.databaseUrl ? createDb(config.databaseUrl) : null
const matchQueue = config.redisUrl ? await openMatchQueue(config.redisUrl) : undefined
const { http } = await buildApp(config, {
  ...(database ? { db: database.db } : {}),
  ...(matchQueue ? { matchQueue } : {}),
})
if (!config.redisUrl) http.log.info('No REDIS_URL: matchmaking pools live in memory')
else if (!matchQueue) http.log.warn(`Redis is not reachable at ${config.redisUrl}: matchmaking pools live in memory`)

http.addHook('onClose', async () => {
  await database?.close()
})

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
