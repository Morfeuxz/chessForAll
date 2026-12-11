import { STANDARD_START_FEN } from '@chessforall/shared'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { checkFlag, type LiveGame, playMove, remainingMs, start, toGameState } from './live.ts'

const T0 = 1_000_000

function newGame(initialSeconds = 60, incrementSeconds = 2, fen = STANDARD_START_FEN): LiveGame {
  const game: LiveGame = {
    id: 'g',
    whiteId: 'w',
    blackId: 'b',
    white: null,
    black: null,
    timeControl: { initialSeconds, incrementSeconds },
    speed: 'blitz',
    rated: false,
    initialFen: fen,
    moves: [],
    chess: new Chess(fen),
    status: 'waiting',
    result: '*',
    winner: null,
    drawOffer: null,
    whiteMs: initialSeconds * 1000,
    blackMs: initialSeconds * 1000,
    lastMoveAt: T0,
    whiteRating: null,
    blackRating: null,
    ratingDiff: null,
  }
  start(game, T0)
  return game
}

describe('playMove', () => {
  it('validates turn, sync and legality', () => {
    const game = newGame()
    expect(playMove(game, 'black', 'e7e5', 0, T0)).toMatchObject({ ok: false, code: 'not_your_turn' })
    expect(playMove(game, 'white', 'e2e5', 0, T0)).toMatchObject({ ok: false, code: 'illegal_move' })
    expect(playMove(game, 'white', 'nonsense', 0, T0)).toMatchObject({ ok: false, code: 'illegal_move' })
    expect(playMove(game, 'white', 'e2e4', 3, T0)).toMatchObject({ ok: false, code: 'bad_request' })
    const ok = playMove(game, 'white', 'e2e4', 0, T0)
    expect(ok).toMatchObject({ ok: true, move: { san: 'e4', ply: 1 }, over: null })
  })

  it('does not run the clock before each side has moved, then charges time and adds the increment', () => {
    const game = newGame(60, 2)
    playMove(game, 'white', 'e2e4', 0, T0 + 10_000)
    playMove(game, 'black', 'e7e5', 1, T0 + 25_000)
    expect(game.whiteMs).toBe(60_000)
    expect(game.blackMs).toBe(60_000)
    expect(toGameState(game, T0 + 25_000).clock).toMatchObject({ running: true, now: T0 + 25_000 })

    // White thinks 5 s: 60 - 5 + 2 = 57 s
    playMove(game, 'white', 'g1f3', 2, T0 + 30_000)
    expect(game.whiteMs).toBe(57_000)
    expect(remainingMs(game, 'black', T0 + 31_000)).toBe(59_000)
  })

  it('ends the game on checkmate', () => {
    const game = newGame()
    const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
    let result
    moves.forEach((uci, ply) => {
      result = playMove(game, ply % 2 === 0 ? 'white' : 'black', uci, ply, T0 + ply * 1000)
    })
    expect(result).toMatchObject({ ok: true, over: { status: 'checkmate', result: '0-1', winner: 'black' } })
    expect(playMove(game, 'white', 'e2e4', 4, T0 + 5000)).toMatchObject({ ok: false, code: 'game_over' })
  })

  it('handles promotion', () => {
    const game = newGame(60, 0, '8/P6k/8/8/8/8/8/K7 w - - 0 1')
    expect(playMove(game, 'white', 'a7a8q', 0, T0)).toMatchObject({ ok: true, move: { san: 'a8=Q' } })
  })

  it('a move that arrives after the flag loses on time', () => {
    const game = newGame(10, 0)
    playMove(game, 'white', 'e2e4', 0, T0)
    playMove(game, 'black', 'e7e5', 1, T0)
    const late = playMove(game, 'white', 'g1f3', 2, T0 + 10_500)
    expect(late).toMatchObject({ ok: true, move: null, over: { status: 'timeout', winner: 'black', result: '0-1' } })
    expect(game.whiteMs).toBe(0)
  })
})

describe('checkFlag', () => {
  it('waits until the time is really over', () => {
    const game = newGame(10, 0)
    playMove(game, 'white', 'e2e4', 0, T0)
    playMove(game, 'black', 'e7e5', 1, T0)
    expect(checkFlag(game, T0 + 9_999)).toBeNull()
    expect(checkFlag(game, T0 + 10_000)).toMatchObject({ status: 'timeout', winner: 'black' })
  })

  it('is a draw when the opponent has only the king', () => {
    const game = newGame(10, 0, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1')
    playMove(game, 'white', 'e2e3', 0, T0)
    playMove(game, 'black', 'e8d8', 1, T0)
    expect(checkFlag(game, T0 + 20_000)).toMatchObject({ status: 'timeout', winner: null, result: '1/2-1/2' })
  })
})
