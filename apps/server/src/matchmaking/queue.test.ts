import { afterAll, describe, expect, it } from 'vitest'
import { MemoryQueue, type MatchQueue } from './queue.ts'
import { connectRedisQueue } from './redisQueue.ts'

// The Redis version runs when TEST_REDIS_URL is set (CI starts a Redis service).
const redisUrl = process.env.TEST_REDIS_URL
const queues: [string, () => Promise<MatchQueue>][] = [['MemoryQueue', async () => new MemoryQueue()]]
if (redisUrl) queues.push(['RedisQueue', () => connectRedisQueue(redisUrl, { prefix: `test-${process.pid}-${Date.now()}:` })])

describe('connectRedisQueue', () => {
  it('fails fast when Redis is not running', async () => {
    await expect(connectRedisQueue('redis://127.0.0.1:1')).rejects.toThrow()
  })
})

describe.each(queues)('%s', (_name, make) => {
  const opened: MatchQueue[] = []
  const fresh = async () => {
    const queue = await make()
    opened.push(queue)
    return queue
  }

  afterAll(async () => {
    for (const queue of opened) {
      await queue.clear()
      await queue.close()
    }
  })

  it('waits when the pool is empty, then pairs the next seeker', async () => {
    const queue = await fresh()
    expect(await queue.seek('3+2', 'a')).toBeNull()
    expect(await queue.poolOf('a')).toBe('3+2')
    expect(await queue.seek('3+2', 'b')).toBe('a')
    expect(await queue.poolOf('a')).toBeNull()
    expect(await queue.poolOf('b')).toBeNull()
  })

  it('wait puts a user at the back without pairing', async () => {
    const queue = await fresh()
    expect(await queue.seek('5+0', 'a')).toBeNull()
    await queue.wait('5+0', 'b')
    await queue.wait('5+0', 'a')
    expect(await queue.poolOf('b')).toBe('5+0')
    expect(await queue.seek('5+0', 'c')).toBe('b')
    expect(await queue.seek('5+0', 'd')).toBe('a')
  })

  it('pairs only within the same pool', async () => {
    const queue = await fresh()
    expect(await queue.seek('1+0', 'a')).toBeNull()
    expect(await queue.seek('5+0', 'b')).toBeNull()
    expect(await queue.seek('5+0', 'c')).toBe('b')
    expect(await queue.seek('5+0', 'd')).toBeNull()
    expect(await queue.seek('1+0', 'e')).toBe('a')
    expect(await queue.seek('5+0', 'f')).toBe('d')
  })

  it('never pairs a user with themselves and moves them between pools', async () => {
    const queue = await fresh()
    expect(await queue.seek('3+0', 'a')).toBeNull()
    expect(await queue.seek('3+0', 'a')).toBeNull()
    expect(await queue.seek('10+0', 'a')).toBeNull()
    expect(await queue.poolOf('a')).toBe('10+0')
    expect(await queue.seek('3+0', 'b')).toBeNull()
  })

  it('cancel removes the user from the pool', async () => {
    const queue = await fresh()
    await queue.seek('3+2', 'a')
    await queue.cancel('a')
    await queue.cancel('unknown')
    expect(await queue.poolOf('a')).toBeNull()
    expect(await queue.seek('3+2', 'b')).toBeNull()
  })

  it('clear empties every pool', async () => {
    const queue = await fresh()
    await queue.seek('3+2', 'a')
    await queue.clear()
    expect(await queue.seek('3+2', 'b')).toBeNull()
  })
})
