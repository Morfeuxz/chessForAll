/**
 * Volunteer teachers, for moderators (no admin screen yet):
 *   pnpm db:teachers                     lists pending applications
 *   pnpm db:teachers list approved       lists approved teachers (or rejected)
 *   pnpm db:teachers approve <username>
 *   pnpm db:teachers reject <username> "note to the applicant"
 */
import { createDb } from '../db/client.ts'
import { databaseErrorMessage, runMigrations } from '../db/migrations.ts'
import { loadRootEnv } from '../env.ts'
import { userRatings } from '../ratings/store.ts'
import { canTeach } from '@chessforall/shared'
import { ageGroupOf } from '../users/age.ts'
import { findMember } from '../users/profile.ts'
import { decide, listApplications } from './store.ts'

loadRootEnv()
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env or export it.')
  process.exit(1)
}

const [command = 'list', arg, ...rest] = process.argv.slice(2)

try {
  await runMigrations(url)
} catch (error) {
  console.error(`Could not reach the database: ${databaseErrorMessage(error)}`)
  process.exit(1)
}
const { db, close } = createDb(url)

try {
  if (command === 'list') {
    const status = arg === 'approved' || arg === 'rejected' ? arg : 'pending'
    const rows = await listApplications(db, status)
    if (rows.length === 0) console.log(`No ${status} applications.`)
    for (const row of rows) {
      const ratings = (await userRatings(db, row.userId)).map((r) => `${r.speed} ${Math.round(r.rating)}`).join(', ')
      console.log(`\n@${row.username} <${row.email}> since ${row.createdAt.toISOString().slice(0, 10)}`)
      console.log(`  languages: ${row.languages.join(', ')} | ratings: ${ratings || 'none yet'}`)
      console.log(`  ${row.bio.replace(/\s+/g, ' ')}`)
    }
  } else if (command === 'approve' || command === 'reject') {
    const member = arg ? await findMember(db, arg) : null
    if (!member) throw new Error(`Unknown member: ${arg ?? '(missing username)'}`)
    const note = rest.join(' ').trim() || null
    if (command === 'approve' && !canTeach(await ageGroupOf(db, member.id))) {
      throw new Error(`@${member.username} is not an adult (or has no birth year): only adults can teach`)
    }
    const done = await decide(db, member.id, command === 'approve' ? 'approved' : 'rejected', note)
    if (!done) throw new Error(`@${member.username} has not applied to teach`)
    console.log(`@${member.username}: ${command === 'approve' ? 'approved' : 'rejected'}`)
  } else {
    throw new Error(`Unknown command "${command}". Use list, approve or reject.`)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await close()
}
