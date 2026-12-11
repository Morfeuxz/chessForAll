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

/** What an "info" line says about the search; score is from the side to move's point of view. */
export interface InfoLine {
  depth: number
  score: { cp: number } | { mate: number }
  pv: string[]
}

/**
 * Reads an "info depth 12 ... score cp 34 ... pv e2e4 e7e5" line. Returns null for
 * info lines without a score (e.g. "info string ..." or "currmove") and bound scores.
 */
export function parseInfoLine(line: string): InfoLine | null {
  if (!line.startsWith('info ')) return null
  const depth = /\bdepth (\d+)/.exec(line)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(line)
  if (!depth || !score || /\b(lowerbound|upperbound)\b/.test(line)) return null
  const pv = /\bpv ((?:[a-h][1-8][a-h][1-8][qrbn]? ?)+)/.exec(line)
  const value = Number(score[2])
  return {
    depth: Number(depth[1]),
    score: score[1] === 'cp' ? { cp: value } : { mate: value },
    pv: pv ? pv[1]!.trim().split(' ') : [],
  }
}
