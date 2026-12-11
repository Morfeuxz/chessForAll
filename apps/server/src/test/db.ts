import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../db/schema.ts'

/** A fresh in-memory PostgreSQL with all migrations applied. */
export async function createTestDb() {
  const client = new PGlite()
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname })
  return { db, close: () => client.close() }
}
