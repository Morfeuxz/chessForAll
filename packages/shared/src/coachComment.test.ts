import { describe, expect, it } from 'vitest'
import { coachComment, coachHint, pickVariant } from './coachComment.ts'

describe('coachComment', () => {
  it('says checkmate on its own', () => {
    expect(coachComment({ quality: 'best', motifs: [{ kind: 'checkmate' }] })).toEqual([{ key: 'reason.checkmate', vars: {} }])
  })

  it('explains a blunder and gives the better move', () => {
    const lines = coachComment({
      quality: 'blunder',
      motifs: [
        { kind: 'check' },
        { kind: 'hangingPiece', piece: 'queen', square: 'd4' },
      ],
      best: 'Nf3',
    })
    expect(lines).toEqual([
      { key: 'quality.blunder', vars: {} },
      { key: 'reason.hangingPiece', vars: { piece: 'queen', square: 'd4' } },
      { key: 'better', vars: { best: 'Nf3' } },
    ])
  })

  it('puts an allowed mate before a lost piece', () => {
    const lines = coachComment({
      quality: 'blunder',
      motifs: [
        { kind: 'sacrifice', piece: 'rook', square: 'e7' },
        { kind: 'mateAllowed', moves: 2 },
      ],
    })
    expect(lines.map((l) => l.key)).toEqual(['quality.blunder', 'reason.mateAllowed'])
  })

  it('calls a failed sacrifice a lost piece, a sound one a sacrifice', () => {
    const motifs = [{ kind: 'sacrifice', piece: 'bishop', square: 'f7' }] as const
    expect(coachComment({ quality: 'mistake', motifs })[1]?.key).toBe('reason.pieceLost')
    expect(coachComment({ quality: 'brilliant', motifs })[1]?.key).toBe('reason.sacrifice')
    expect(coachComment({ quality: 'best', motifs })).toHaveLength(1)
  })

  it('praises a fork with its targets', () => {
    const lines = coachComment({
      quality: 'best',
      motifs: [
        { kind: 'check' },
        {
          kind: 'fork',
          piece: 'knight',
          square: 'c7',
          targets: [
            { piece: 'king', square: 'e8' },
            { piece: 'rook', square: 'a8' },
          ],
        },
      ],
    })
    expect(lines[1]).toEqual({ key: 'reason.fork', vars: { piece: 'knight', square: 'c7', targets: ['king', 'rook'] } })
  })

  it('does not suggest a better move after a good one', () => {
    expect(coachComment({ quality: 'good', motifs: [], best: 'e4' })).toEqual([{ key: 'quality.good', vars: {} }])
  })
})

describe('coachHint', () => {
  it('gives the theme and the piece, never the square', () => {
    expect(coachHint({ motifs: [{ kind: 'capture', piece: 'rook', square: 'a8' }], piece: 'bishop' })).toEqual([
      { key: 'hint.capture', vars: {} },
      { key: 'hint.piece', vars: { piece: 'bishop' } },
    ])
    expect(coachHint({ motifs: [], piece: 'pawn' })[0]?.key).toBe('hint.calm')
  })
})

describe('pickVariant', () => {
  it('stays inside the list and is stable', () => {
    for (let seed = 0; seed < 50; seed++) {
      const index = pickVariant(5, seed)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(index).toBeLessThan(5)
      expect(pickVariant(5, seed)).toBe(index)
    }
    expect(pickVariant(0, 3)).toBe(0)
  })
})
