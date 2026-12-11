import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'

const config = loadConfig()
const { http } = await buildApp(config)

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
