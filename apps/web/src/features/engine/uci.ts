import type { Square } from 'chess.js'

export interface UciMove {
  from: Square
  to: Square
  promotion?: 'q' | 'r' | 'b' | 'n'
}

const UCI_MOVE = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

/** Parses a UCI move such as "e2e4" or "e7e8q". Returns null for anything else (e.g. "(none)"). */
export function parseUciMove(uci: string): UciMove | null {
  const match = UCI_MOVE.exec(uci)
  if (!match) return null
  const [, from, to, promotion] = match
  return {
    from: from as Square,
    to: to as Square,
    ...(promotion ? { promotion: promotion as UciMove['promotion'] } : {}),
  }
}

/** Reads the move from a "bestmove e2e4 ponder e7e5" line. */
export function parseBestMoveLine(line: string): string | null {
  const match = /^bestmove (\S+)/.exec(line)
  return match ? match[1]! : null
}
