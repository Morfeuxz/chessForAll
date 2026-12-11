// Fills the puzzle table. Runs the migrations first, so it works on a new database.
//
//   pnpm db:puzzles                      starter set (11 checkmates written for chessForAll)
//   pnpm db:puzzles --lichess            starter set + downloads the open Lichess database (CC0)
//   pnpm db:puzzles --file puzzles.csv   starter set + a Lichess CSV already on disk (.csv or .csv.zst)
//
// Lichess options: --limit <n> (default 100000; 0 = all, about 5 million),
// --min-popularity <-100..100> (default 80), --min-plays <n> (default 500).
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { parseArgs } from 'node:util'
import { createZstdDecompress } from 'node:zlib'
import { createDb } from '../db/client.ts'
import { databaseErrorMessage, runMigrations } from '../db/migrations.ts'
import { loadRootEnv } from '../env.ts'
import { importLichessPuzzles, importStarterPuzzles, LICHESS_PUZZLES_URL } from './import.ts'

const { values } = parseArgs({
  options: {
    lichess: { type: 'boolean', default: false },
    file: { type: 'string' },
    limit: { type: 'string', default: '100000' },
    'min-popularity': { type: 'string', default: '80' },
    'min-plays': { type: 'string', default: '500' },
  },
})

loadRootEnv()
const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env or export it.')
  process.exit(1)
}

const numberOption = (name: 'limit' | 'min-popularity' | 'min-plays') => {
  const n = Number(values[name])
  if (!Number.isInteger(n)) {
    console.error(`--${name} must be a whole number`)
    process.exit(1)
  }
  return n
}
const limit = numberOption('limit')

async function source(): Promise<Readable | null> {
  if (values.file) {
    const file = createReadStream(values.file)
    return values.file.endsWith('.zst') ? file.pipe(createZstdDecompress()) : file
  }
  if (!values.lichess) return null
  console.log(`Downloading ${LICHESS_PUZZLES_URL} ...`)
  const response = await fetch(LICHESS_PUZZLES_URL)
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`)
  return Readable.fromWeb(response.body).pipe(createZstdDecompress())
}

try {
  await runMigrations(url)
} catch (error) {
  console.error(`Could not use the database: ${databaseErrorMessage(error)}`)
  process.exit(1)
}

const { db, close } = createDb(url)
try {
  console.log(`Starter set: ${await importStarterPuzzles(db)} puzzles.`)
  const input = await source()
  if (input) {
    const lines = createInterface({ input, crlfDelay: Infinity })
    const accepted = await importLichessPuzzles(db, lines, {
      limit: limit === 0 ? Infinity : limit,
      minPopularity: numberOption('min-popularity'),
      minPlays: numberOption('min-plays'),
      onProgress: (n) => process.stdout.write(`\r${n} puzzles imported`),
    })
    lines.close()
    input.destroy()
    console.log(`\rLichess: ${accepted} puzzles imported (already present ones kept).`)
  }
} catch (error) {
  console.error('Puzzle import failed:', error)
  process.exitCode = 1
} finally {
  await close()
}
