import { describe, expect, it } from 'vitest'
import { displayedMs, formatClock } from './clock'

const clock = { whiteMs: 60_000, blackMs: 30_000, updatedAt: 1_000, running: true, now: 3_000 }

describe('displayedMs', () => {
  it('counts down only the side to move, from the server time', () => {
    const snapshot = { clock, receivedAt: 500 }
    // 2 s passed on the server before sending, 1 s locally after receiving
    expect(displayedMs(snapshot, 'white', 'white', 1_500)).toBe(57_000)
    expect(displayedMs(snapshot, 'black', 'white', 1_500)).toBe(30_000)
  })

  it('does not run before the clock starts and never goes below zero', () => {
    expect(displayedMs({ clock: { ...clock, running: false }, receivedAt: 0 }, 'white', 'white', 99_999)).toBe(60_000)
    expect(displayedMs({ clock, receivedAt: 0 }, 'white', 'white', 999_999)).toBe(0)
  })
})

describe('formatClock', () => {
  it('formats minutes, hours and tenths', () => {
    expect(formatClock(300_000)).toBe('5:00')
    expect(formatClock(42_000)).toBe('0:42')
    expect(formatClock(9_450)).toBe('9.4')
    expect(formatClock(3_725_000)).toBe('1:02:05')
  })
})
