import { STANDARD_START_FEN } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import { parsePgn, toPgn } from './pgn'

const PGN = `[Event "Casual"]
[White "Ana"]
[Black "Bia"]
[Result "0-1"]

1. f3 {um lance ruim} e5 2. g4 (2. e4) Qh4# 0-1`

describe('parsePgn', () => {
  it('reads moves as UCI, players and result, ignoring comments and variations', () => {
    expect(parsePgn(PGN)).toEqual({
      initialFen: STANDARD_START_FEN,
      moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
      white: 'Ana',
      black: 'Bia',
      result: '0-1',
    })
  })

  it('accepts bare movetext and promotions', () => {
    const fen = '8/P7/8/8/8/8/8/k6K w - - 0 1'
    const parsed = parsePgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n1. a8=Q+ *`)
    expect(parsed).toMatchObject({ initialFen: fen, moves: ['a7a8q'] })
    expect(parsePgn('1. e4 e5')).toMatchObject({ moves: ['e2e4', 'e7e5'] })
  })

  it('refuses invalid PGN and illegal moves', () => {
    expect(parsePgn('1. e5')).toBeNull()
    expect(parsePgn('isto não é pgn')).toBeNull()
  })
})

describe('toPgn', () => {
  it('writes a PGN that reads back to the same game', () => {
    const source = { initialFen: STANDARD_START_FEN, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], white: 'Ana' }
    const pgn = toPgn(source, new Date(2026, 11, 11))
    expect(pgn).toContain('[Date "2026.12.11"]')
    expect(pgn).toContain('[White "Ana"]')
    expect(pgn).toContain('[Black "?"]')
    expect(pgn).toContain('[Result "0-1"]')
    expect(pgn.trim().endsWith('2. g4 Qh4# 0-1')).toBe(true)
    expect(parsePgn(pgn)?.moves).toEqual(source.moves)
  })

  it('marks an unfinished game with *', () => {
    expect(toPgn({ initialFen: STANDARD_START_FEN, moves: ['e2e4'] }).trim().endsWith('1. e4 *')).toBe(true)
  })
})
