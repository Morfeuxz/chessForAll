import { STANDARD_START_FEN } from '@chessforall/shared'
import { Chess } from 'chess.js'

/** A game to analyse: where it starts and its moves in UCI. */
export interface AnalysisSource {
  initialFen: string
  moves: string[]
  white?: string
  black?: string
  result?: string
}

/** Reads the first game of a PGN. Null when it is not valid PGN or has illegal moves. */
export function parsePgn(text: string): AnalysisSource | null {
  const chess = new Chess()
  try {
    chess.loadPgn(text.trim())
  } catch {
    return null
  }
  const headers = chess.getHeaders()
  const history = chess.history({ verbose: true })
  const initialFen = history[0]?.before ?? headers.FEN ?? STANDARD_START_FEN
  const known = (value: string | undefined) => (value && value !== '?' ? value : undefined)
  const white = known(headers.White)
  const black = known(headers.Black)
  const result = known(headers.Result)
  return {
    initialFen,
    moves: history.map((m) => m.lan),
    ...(white ? { white } : {}),
    ...(black ? { black } : {}),
    ...(result ? { result } : {}),
  }
}

/** The game as PGN, for games that are not stored on the server (local and against the computer). */
export function toPgn(source: AnalysisSource, date = new Date()): string {
  const chess = new Chess(source.initialFen)
  for (const uci of source.moves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
  }
  const result = source.result ?? resultOf(chess)
  chess.setHeader('Event', 'chessForAll')
  chess.setHeader('Date', `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`)
  chess.setHeader('White', source.white ?? '?')
  chess.setHeader('Black', source.black ?? '?')
  chess.setHeader('Result', result)
  if (source.initialFen !== STANDARD_START_FEN) {
    chess.setHeader('SetUp', '1')
    chess.setHeader('FEN', source.initialFen)
  }
  const pgn = chess.pgn()
  return pgn.trimEnd().endsWith(result) ? `${pgn}\n` : `${pgn} ${result}\n`
}

function resultOf(chess: Chess): string {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? '0-1' : '1-0'
  if (chess.isDraw()) return '1/2-1/2'
  return '*'
}

/** Offers a text file for download. */
export function downloadText(filename: string, text: string, type = 'application/x-chess-pgn') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
