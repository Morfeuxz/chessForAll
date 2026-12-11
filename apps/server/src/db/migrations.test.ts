import { describe, expect, it } from 'vitest'
import { databaseErrorMessage, isNotReady, runMigrationsWhenReady } from './migrations.ts'

const refused = (address: string) => Object.assign(new Error(`connect ECONNREFUSED ${address}`), { code: 'ECONNREFUSED' })

describe('databaseErrorMessage', () => {
  it('explains an AggregateError with an empty message', () => {
    const error = new Error('Failed query', { cause: new AggregateError([refused('::1:5432'), refused('127.0.0.1:5432')], '') })
    expect(databaseErrorMessage(error)).toBe('connect ECONNREFUSED ::1:5432; connect ECONNREFUSED 127.0.0.1:5432')
    expect(isNotReady(error)).toBe(true)
  })

  it('falls back to the error code and reads drizzle causes', () => {
    expect(databaseErrorMessage(Object.assign(new Error(''), { code: 'ECONNRESET' }))).toBe('ECONNRESET')
    expect(databaseErrorMessage(new Error('Failed query', { cause: new Error('role "x" does not exist') }))).toBe(
      'role "x" does not exist',
    )
    expect(isNotReady(new Error('role "x" does not exist'))).toBe(false)
  })
})

describe('runMigrationsWhenReady', () => {
  it('gives up after the wait when nothing listens', async () => {
    const waits: string[] = []
    await expect(
      runMigrationsWhenReady('postgres://nobody@127.0.0.1:1/none', { waitMs: 0, onWait: (r) => waits.push(r) }),
    ).rejects.toThrow()
    expect(waits).toEqual([])
  })
})
