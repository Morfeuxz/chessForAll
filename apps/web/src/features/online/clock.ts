import type { ClockState, Color } from '@chessforall/shared'

/** A clock snapshot plus the local time (performance.now) when it arrived. */
export interface ClockSnapshot {
  clock: ClockState
  receivedAt: number
}

/**
 * Time left for `color`, in ms, at local time `nowLocal`. Uses the server time in
 * the message (`clock.now`), so a wrong computer clock does not matter.
 */
export function displayedMs(snapshot: ClockSnapshot, color: Color, toMove: Color, nowLocal: number): number {
  const { clock, receivedAt } = snapshot
  const stored = color === 'white' ? clock.whiteMs : clock.blackMs
  if (!clock.running || color !== toMove) return Math.max(0, stored)
  const elapsed = clock.now - clock.updatedAt + (nowLocal - receivedAt)
  return Math.max(0, stored - elapsed)
}

/** "5:00", "0:42", and tenths under 10 seconds: "9.4". */
export function formatClock(ms: number): string {
  if (ms < 10_000) return (Math.floor(ms / 100) / 10).toFixed(1)
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}
