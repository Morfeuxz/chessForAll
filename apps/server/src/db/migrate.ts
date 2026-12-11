// Applies the SQL migrations in ./drizzle to the database in DATABASE_URL.
// Usage: pnpm --filter @chessforall/server db:migrate
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { loadRootEnv } from '../env.ts'

loadRootEnv()

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env or export it.')
  process.exit(1)
}

const client = postgres(url, { max: 1 })
try {
  await migrate(drizzle(client), { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname })
  console.log('Migrations applied.')
} finally {
  await client.end()
}
