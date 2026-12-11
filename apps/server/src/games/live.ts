import {
  type ClockState,
  type Color,
  type ErrorCode,
  type GameOverEvent,
  type GameResult,
  type GameState,
  type GameStatus,
  isFinished,
  type MovePlayedEvent,
  type PlayerInfo,
  type RatingDiff,
  type Speed,
  type TimeControl,
} from '@chessforall/shared'
import { Chess } from 'chess.js'

/**
 * A game in memory. Pure rules and clock math live here, with no I/O,
 * so they can be tested move by move. `now` is always passed in (epoch ms).
 */
export interface LiveGame {
  id: string
  whiteId: string | null
  blackId: string | null
  white: PlayerInfo | null
  black: PlayerInfo | null
  timeControl: TimeControl
  speed: Speed
  rated: boolean
  initialFen: string
  moves: string[]
  chess: Chess
  status: GameStatus
  result: GameResult
  winner: Color | null
  drawOffer: Color | null
  whiteMs: number
  blackMs: number
  /** When the side to move started thinking (epoch ms). */
  lastMoveAt: number
  /** Ratings when a rated game started (shown instead of the current ones). */
  whiteRating: number | null
  blackRating: number | null
  ratingDiff: RatingDiff | null
}

export type MoveOutcome =
  | { ok: true; move: MovePlayedEvent | null; over: GameOverEvent | null }
  | { ok: false; code: ErrorCode; message: string }

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

export function sideToMove(game: LiveGame): Color {
  return game.chess.turn() === 'w' ? 'white' : 'black'
}

export function opposite(color: Color): Color {
  return color === 'white' ? 'black' : 'white'
}

/** The clock runs only after each side has made its first move. */
export function clockRunning(game: LiveGame): boolean {
  return game.status === 'started' && game.moves.length >= 2
}

/** Time left for `color` at `now`, counting the side to move's current think. */
export function remainingMs(game: LiveGame, color: Color, now: number): number {
  const stored = color === 'white' ? game.whiteMs : game.blackMs
  if (!clockRunning(game) || sideToMove(game) !== color) return stored
  return stored - (now - game.lastMoveAt)
}

export function clockState(game: LiveGame, now: number): ClockState {
  return {
    whiteMs: game.whiteMs,
    blackMs: game.blackMs,
    updatedAt: game.lastMoveAt,
    running: clockRunning(game),
    now,
  }
}

export function toGameState(game: LiveGame, now: number): GameState {
  return {
    id: game.id,
    white: withRating(game.white, game.whiteRating),
    black: withRating(game.black, game.blackRating),
    timeControl: game.timeControl,
    speed: game.speed,
    rated: game.rated,
    initialFen: game.initialFen,
    fen: game.chess.fen(),
    moves: [...game.moves],
    clock: clockState(game, now),
    status: game.status,
    result: game.result,
    winner: game.winner,
    drawOffer: game.drawOffer,
    ratingDiff: game.ratingDiff,
  }
}

function withRating(player: PlayerInfo | null, rating: number | null): PlayerInfo | null {
  return player && rating !== null && !player.isGuest ? { ...player, rating } : player
}

/** Starts the game once both seats are taken. */
export function start(game: LiveGame, now: number): void {
  game.status = 'started'
  game.lastMoveAt = now
}

/** Ends the game. `winner` null means a draw (or an abort). */
export function finish(game: LiveGame, status: GameStatus, winner: Color | null): GameOverEvent {
  game.status = status
  game.winner = winner
  game.result = status === 'aborted' ? '*' : winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2'
  game.drawOffer = null
  return { gameId: game.id, status: game.status, result: game.result, winner: game.winner }
}

/**
 * If the side to move has run out of time, ends the game. A player who flags
 * loses, unless the opponent has only a bare king (then it is a draw).
 */
export function checkFlag(game: LiveGame, now: number): GameOverEvent | null {
  if (game.status !== 'started') return null
  const mover = sideToMove(game)
  if (remainingMs(game, mover, now) > 0) return null
  if (mover === 'white') game.whiteMs = 0
  else game.blackMs = 0
  game.lastMoveAt = now
  const winner = opposite(mover)
  return finish(game, 'timeout', hasOnlyKing(game.chess, winner) ? null : winner)
}

/**
 * Plays `uci` for `color`. `ply` must be the number of moves already played.
 * `move` is null when the player had already run out of time (then `over` says so).
 */
export function playMove(game: LiveGame, color: Color, uci: string, ply: number, now: number): MoveOutcome {
  if (isFinished(game.status)) return { ok: false, code: 'game_over', message: 'The game is over' }
  if (game.status !== 'started') return { ok: false, code: 'bad_request', message: 'The game has not started' }
  if (sideToMove(game) !== color) return { ok: false, code: 'not_your_turn', message: 'Not your turn' }
  if (ply !== game.moves.length) return { ok: false, code: 'bad_request', message: 'Out of sync, reload the game' }

  const match = UCI.exec(uci)
  if (!match) return { ok: false, code: 'illegal_move', message: 'Invalid move' }
  const [, from, to, promotion] = match

  // Time is checked before the move: a move that arrives after the flag does not count.
  const flagged = checkFlag(game, now)
  if (flagged) return { ok: true, move: null, over: flagged }

  let san: string
  try {
    san = game.chess.move({ from: from!, to: to!, ...(promotion ? { promotion } : {}) }).san
  } catch {
    return { ok: false, code: 'illegal_move', message: 'Illegal move' }
  }

  if (clockRunning(game)) {
    const spent = now - game.lastMoveAt
    const bonus = game.timeControl.incrementSeconds * 1000
    if (color === 'white') game.whiteMs = game.whiteMs - spent + bonus
    else game.blackMs = game.blackMs - spent + bonus
  }
  game.moves.push(uci)
  game.lastMoveAt = now
  // A pending draw offer from the opponent is declined by playing on.
  if (game.drawOffer === opposite(color)) game.drawOffer = null

  const move: MovePlayedEvent = {
    gameId: game.id,
    uci,
    san,
    fen: game.chess.fen(),
    ply: game.moves.length,
    clock: clockState(game, now),
  }
  return { ok: true, move, over: checkBoardEnd(game) }
}

function checkBoardEnd(game: LiveGame): GameOverEvent | null {
  const chess = game.chess
  if (chess.isCheckmate()) return finish(game, 'checkmate', opposite(sideToMove(game)))
  if (chess.isStalemate()) return finish(game, 'stalemate', null)
  if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves()) {
    return finish(game, 'draw', null)
  }
  return null
}

function hasOnlyKing(chess: Chess, color: Color): boolean {
  const c = color === 'white' ? 'w' : 'b'
  return chess
    .board()
    .flat()
    .every((square) => square === null || square.color !== c || square.type === 'k')
}
