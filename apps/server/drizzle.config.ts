import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Same .env as `pnpm dev` (repository root), when it exists.
if (existsSync('../../.env')) process.loadEnvFile('../../.env')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://chessforall:chessforall@localhost:5432/chessforall',
  },
  strict: true,
})
