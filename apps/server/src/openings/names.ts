import { readFileSync } from 'node:fs'
import { type OpeningName, positionKey } from '@chessforall/shared'
import { Chess } from 'chess.js'

let byPosition: Map<string, OpeningName> | null = null

/** Opening names by position key, read from names.tsv on first use (about 3,900 lines). */
export function openingNames(): Map<string, OpeningName> {
  byPosition ??= parseOpeningNames(readFileSync(new URL('./names.tsv', import.meta.url), 'utf8'))
  return byPosition
}

/** Named opening of a position, or null. */
export function openingName(fen: string): OpeningName | null {
  return openingNames().get(positionKey(fen)) ?? null
}

/**
 * Parses the lichess-org/chess-openings TSV (eco, name, pgn). When two lines
 * reach the same position, the first one wins: the files are ordered by ECO.
 */
export function parseOpeningNames(tsv: string): Map<string, OpeningName> {
  const names = new Map<string, OpeningName>()
  for (const line of tsv.split('\n').slice(1)) {
    const [eco, name, pgn] = line.split('\t')
    if (!eco || !name || !pgn) continue
    const chess = new Chess()
    try {
      for (const san of pgn.split(/\s+/)) if (san && !/^\d+\.$/.test(san)) chess.move(san)
    } catch {
      continue
    }
    const key = positionKey(chess.fen())
    if (!names.has(key)) names.set(key, { eco, name })
  }
  return names
}
