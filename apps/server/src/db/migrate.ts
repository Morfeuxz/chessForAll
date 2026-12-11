// Applies the SQL migrations in ./drizzle to the database in DATABASE_URL.
// Usage: pnpm --filter @chessforall/server db:migrate (the server also runs them on startup)
import { loadRootEnv } from '../env.ts'
import { databaseErrorMessage, runMigrations } from './migrations.ts'

loadRootEnv()

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env or export it.')
  process.exit(1)
}

try {
  await runMigrations(url)
  console.log('Migrations applied.')
} catch (error) {
  console.error(`Could not migrate the database: ${databaseErrorMessage(error)}`)
  process.exit(1)
}
