import type { SeekMatchedEvent } from '@chessforall/shared'
import { describe, expect, it, vi } from 'vitest'
import { MemoryQueue } from './queue.ts'
import { Matchmaker } from './service.ts'

const log = { info: vi.fn() } as never

function setup(online: Set<string>, blocked: [string, string][] = []) {
  const queue = new MemoryQueue()
  const createMatch = vi.fn(async () => 'game1')
  const notified: [string, SeekMatchedEvent][] = []
  const matchmaker = new Matchmaker({
    queue,
    games: { createMatch },
    isOnline: (id) => online.has(id),
    canPair: async (a, b) => !blocked.some(([x, y]) => (x === a && y === b) || (x === b && y === a)),
    notify: (id, event) => notified.push([id, event]),
    log,
  })
  return { queue, createMatch, notified, matchmaker }
}

describe('Matchmaker', () => {
  it('never pairs players who blocked each other, and keeps them waiting', async () => {
    const { queue, createMatch, matchmaker } = setup(new Set(['a', 'b', 'c']), [['a', 'b']])
    await matchmaker.seek('a', '3+0')
    await matchmaker.seek('b', '3+0')
    expect(createMatch).not.toHaveBeenCalled()
    expect(await queue.poolOf('a')).toBe('3+0')
    expect(await queue.poolOf('b')).toBe('3+0')
    await matchmaker.seek('c', '3+0')
    expect(createMatch).toHaveBeenCalledTimes(1)
    const [white, black] = createMatch.mock.calls[0] as unknown as [string, string]
    expect([white, black].sort()).toEqual(['b', 'c'])
    expect(await queue.poolOf('a')).toBe('3+0')
  })

  it('skips a waiting player who is no longer connected', async () => {
    const { createMatch, notified, matchmaker } = setup(new Set(['b', 'c']))
    await matchmaker.seek('stale', '5+0')
    await matchmaker.seek('b', '5+0')
    expect(createMatch).not.toHaveBeenCalled()
    await matchmaker.seek('c', '5+0')
    expect(createMatch).toHaveBeenCalledTimes(1)
    const [white, black, timeControl] = createMatch.mock.calls[0] as unknown as [string, string, object]
    expect([white, black].sort()).toEqual(['b', 'c'])
    expect(timeControl).toEqual({ initialSeconds: 300, incrementSeconds: 0 })
    expect(notified.map(([id]) => id).sort()).toEqual(['b', 'c'])
    expect(notified[0]![1]).toEqual({ pool: '5+0', gameId: 'game1' })
  })

  it('refuses guests without a session and unknown pools', async () => {
    const { matchmaker, queue } = setup(new Set())
    expect(await matchmaker.seek(null, '5+0')).toMatchObject({ ok: false, error: { code: 'unauthorized' } })
    expect(await matchmaker.seek('a', '7+7')).toMatchObject({ ok: false, error: { code: 'bad_request' } })
    expect(await queue.poolOf('a')).toBeNull()
  })
})
