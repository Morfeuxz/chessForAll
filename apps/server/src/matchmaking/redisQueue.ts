import { createClient } from '@redis/client'
import type { MatchQueue } from './queue.ts'

/*
 * Layout (prefix "mm:"):
 *   mm:seekers           hash   userId -> pool id
 *   mm:pool:<pool id>    zset   userId scored by the time they started waiting (kept increasing)
 * Scripts keep each operation atomic across server processes.
 */
const SEEK = `
local seekers, user, pool, now, prefix = KEYS[1], ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local previous = redis.call('HGET', seekers, user)
if previous then
  redis.call('ZREM', prefix .. previous, user)
  redis.call('HDEL', seekers, user)
end
local key = prefix .. pool
local first = redis.call('ZRANGE', key, 0, 0)[1]
if first then
  redis.call('ZREM', key, first)
  redis.call('HDEL', seekers, first)
  return first
end
local last = redis.call('ZRANGE', key, -1, -1, 'WITHSCORES')[2]
local score = tonumber(now)
if last and tonumber(last) >= score then score = tonumber(last) + 1 end
redis.call('ZADD', key, score, user)
redis.call('HSET', seekers, user, pool)
return false
`

const WAIT = `
local seekers, user, pool, now, prefix = KEYS[1], ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local previous = redis.call('HGET', seekers, user)
if previous then
  redis.call('ZREM', prefix .. previous, user)
end
local key = prefix .. pool
-- Strictly after the last one, even within the same millisecond.
local last = redis.call('ZRANGE', key, -1, -1, 'WITHSCORES')[2]
local score = tonumber(now)
if last and tonumber(last) >= score then score = tonumber(last) + 1 end
redis.call('ZADD', key, score, user)
redis.call('HSET', seekers, user, pool)
return 0
`

const CANCEL = `
local pool = redis.call('HGET', KEYS[1], ARGV[1])
if pool then
  redis.call('ZREM', ARGV[2] .. pool, ARGV[1])
  redis.call('HDEL', KEYS[1], ARGV[1])
end
return 0
`

/**
 * Connects to Redis; the queue owns the connection and closes it in close().
 * Fails fast when Redis is not there at startup; once connected, it reconnects
 * after drops (commands fail meanwhile).
 */
export async function connectRedisQueue(
  url: string,
  options: { prefix?: string; onError?: (error: unknown) => void } = {},
): Promise<MatchQueue> {
  const prefix = options.prefix ?? 'mm:'
  let connected = false
  const client = createClient({
    url,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy: (retries) => (connected ? Math.min(retries * 200, 5000) : false),
    },
  })
  // Without a listener, a connection error would crash the process. A failed
  // first connection is reported by connect() itself.
  client.on('error', (error: unknown) => {
    if (connected) options.onError?.(error)
  })
  await client.connect()
  connected = true
  const seekers = `${prefix}seekers`
  const poolPrefix = `${prefix}pool:`

  return {
    async seek(pool, userId) {
      const opponent = await client.eval(SEEK, { keys: [seekers], arguments: [userId, pool, String(Date.now()), poolPrefix] })
      return typeof opponent === 'string' ? opponent : null
    },
    async wait(pool, userId) {
      await client.eval(WAIT, { keys: [seekers], arguments: [userId, pool, String(Date.now()), poolPrefix] })
    },
    async cancel(userId) {
      await client.eval(CANCEL, { keys: [seekers], arguments: [userId, poolPrefix] })
    },
    async poolOf(userId) {
      return (await client.hGet(seekers, userId)) ?? null
    },
    async clear() {
      const keys = [seekers]
      for await (const batch of client.scanIterator({ MATCH: `${poolPrefix}*`, COUNT: 100 })) keys.push(...batch)
      await client.del(keys)
    },
    async close() {
      client.destroy()
    },
  }
}
