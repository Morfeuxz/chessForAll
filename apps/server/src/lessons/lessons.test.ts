import { findLesson, type LessonProgress, type LessonProgressResponse } from '@chessforall/shared'
import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { loadConfig } from '../config.ts'
import { createTestDb } from '../test/db.ts'

const testDb = await createTestDb()
const config = { ...loadConfig({}), logLevel: 'silent', prettyLogs: false }
const app = await buildApp(config, { db: testDb.db })
const origin = config.corsOrigins[0]!

afterAll(async () => {
  await app.http.close()
  await testDb.close()
})

async function guestCookie(): Promise<string> {
  const response = await app.http.inject({ method: 'POST', url: '/api/auth/sign-in/anonymous', payload: {}, headers: { origin } })
  const raw = response.headers['set-cookie']
  return (Array.isArray(raw) ? raw : [String(raw)]).map((c) => c.split(';')[0]).join('; ')
}

const put = (id: string, step: unknown, cookie?: string) =>
  app.http.inject({
    method: 'PUT',
    url: `/api/lessons/${id}/progress`,
    payload: { step },
    headers: cookie ? { cookie } : {},
  })

describe('lesson progress', () => {
  const lesson = findLesson('goal-checkmate')!
  const total = lesson.steps.length

  it('needs a session', async () => {
    expect((await app.http.inject({ method: 'GET', url: '/api/lessons/progress' })).statusCode).toBe(401)
    expect((await put(lesson.id, 1)).statusCode).toBe(401)
  })

  it('saves the furthest step and the completion, also for guests', async () => {
    const cookie = await guestCookie()
    expect((await put(lesson.id, 1, cookie)).json<LessonProgress>()).toEqual({ lessonId: lesson.id, step: 1, completed: false })
    expect((await put(lesson.id, total, cookie)).json<LessonProgress>()).toMatchObject({ step: total, completed: true })
    // Doing it again from the start does not lose anything.
    expect((await put(lesson.id, 0, cookie)).json<LessonProgress>()).toMatchObject({ step: total, completed: true })
    await put('rook-moves', 1, cookie)

    const list = await app.http.inject({ method: 'GET', url: '/api/lessons/progress', headers: { cookie } })
    expect(list.json<LessonProgressResponse>().progress).toEqual(
      expect.arrayContaining([
        { lessonId: lesson.id, step: total, completed: true },
        { lessonId: 'rook-moves', step: 1, completed: false },
      ]),
    )
    // Each user only sees their own progress.
    const other = await app.http.inject({ method: 'GET', url: '/api/lessons/progress', headers: { cookie: await guestCookie() } })
    expect(other.json<LessonProgressResponse>().progress).toEqual([])
  })

  it('refuses unknown lessons and bad steps', async () => {
    const cookie = await guestCookie()
    expect((await put('nope', 1, cookie)).statusCode).toBe(404)
    expect((await put(lesson.id, total + 1, cookie)).statusCode).toBe(400)
    expect((await put(lesson.id, -1, cookie)).statusCode).toBe(400)
    expect((await put(lesson.id, 1.5, cookie)).statusCode).toBe(400)
    expect((await put(lesson.id, 'x', cookie)).statusCode).toBe(400)
  })
})
