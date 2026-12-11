import { speedOf, type Speed, type TimeControl } from './game.ts'

/**
 * Matchmaking pools: players who seek the same pool are paired, first come,
 * first served. A pool id is "<minutes>+<increment seconds>", e.g. "3+2".
 */
export interface SeekPool {
  id: string
  timeControl: TimeControl
  speed: Speed
}

const pool = (minutes: number, increment: number): SeekPool => {
  const timeControl = { initialSeconds: minutes * 60, incrementSeconds: increment }
  return { id: `${minutes}+${increment}`, timeControl, speed: speedOf(timeControl) }
}

export const SEEK_POOLS: readonly SeekPool[] = [
  pool(1, 0),
  pool(2, 1),
  pool(3, 0),
  pool(3, 2),
  pool(5, 0),
  pool(5, 3),
  pool(10, 0),
  pool(10, 5),
  pool(15, 10),
  pool(30, 0),
]

export function findPool(id: string): SeekPool | undefined {
  return SEEK_POOLS.find((p) => p.id === id)
}
