import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createDb } from './db/client.ts'
import { loadRootEnv } from './env.ts'

loadRootEnv()

const config = loadConfig()
const database = config.databaseUrl ? createDb(config.databaseUrl) : null
const { http } = await buildApp(config, database ? { db: database.db } : {})

http.addHook('onClose', async () => {
  await database?.close()
})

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
