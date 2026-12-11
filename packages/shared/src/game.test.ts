import { describe, expect, it } from 'vitest'
import { isFinished, speedOf } from './game.ts'

describe('speedOf', () => {
  it.each([
    [{ initialSeconds: 60, incrementSeconds: 0 }, 'bullet'],
    [{ initialSeconds: 120, incrementSeconds: 1 }, 'bullet'],
    [{ initialSeconds: 180, incrementSeconds: 0 }, 'blitz'],
    [{ initialSeconds: 180, incrementSeconds: 2 }, 'blitz'],
    [{ initialSeconds: 300, incrementSeconds: 3 }, 'blitz'],
    [{ initialSeconds: 600, incrementSeconds: 0 }, 'rapid'],
    [{ initialSeconds: 900, incrementSeconds: 10 }, 'rapid'],
    [{ initialSeconds: 1800, incrementSeconds: 0 }, 'classical'],
  ] as const)('%o is %s', (tc, expected) => {
    expect(speedOf(tc)).toBe(expected)
  })
})

describe('isFinished', () => {
  it('is false only while waiting or started', () => {
    expect(isFinished('waiting')).toBe(false)
    expect(isFinished('started')).toBe(false)
    expect(isFinished('checkmate')).toBe(true)
    expect(isFinished('draw')).toBe(true)
  })
})
