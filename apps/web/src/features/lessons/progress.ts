import type { LessonProgress, LessonProgressResponse } from '@chessforall/shared'
import { useCallback, useEffect, useState } from 'react'
import { useCurrentUser } from '../auth/session'

const STORAGE_KEY = 'chessforall-lessons'

/** Steps finished per lesson id. */
export type ProgressMap = Record<string, number>

function readLocal(): ProgressMap {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return value && typeof value === 'object' ? (value as ProgressMap) : {}
  } catch {
    return {}
  }
}

function writeLocal(map: ProgressMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // No storage (private mode): progress lives only on the server, if signed in.
  }
}

/** Keeps the furthest step of each lesson from both maps. */
export function mergeProgress(a: ProgressMap, b: ProgressMap): ProgressMap {
  const merged: ProgressMap = { ...a }
  for (const [id, step] of Object.entries(b)) merged[id] = Math.max(merged[id] ?? 0, step)
  return merged
}

/**
 * Lesson progress: kept in this browser, and on the server when there is a
 * session (guests included), so it follows the account to other devices.
 */
export function useLessonProgress() {
  const { user } = useCurrentUser()
  const [progress, setProgress] = useState<ProgressMap>(readLocal)
  const userId = user?.id ?? null

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetch('/api/lessons/progress')
      .then((response) => (response.ok ? (response.json() as Promise<LessonProgressResponse>) : null))
      .then(
        (body) => {
          if (cancelled || !body) return
          const remote = Object.fromEntries(body.progress.map((p: LessonProgress) => [p.lessonId, p.step]))
          setProgress((local) => {
            const merged = mergeProgress(local, remote)
            writeLocal(merged)
            // Steps done here before signing in go up to the server too.
            for (const [id, step] of Object.entries(merged)) if (step > (remote[id] ?? 0)) void sendProgress(id, step)
            return merged
          })
        },
        () => undefined,
      )
    return () => {
      cancelled = true
    }
  }, [userId])

  const save = useCallback(
    (lessonId: string, step: number) => {
      setProgress((current) => {
        if ((current[lessonId] ?? 0) >= step) return current
        const next = { ...current, [lessonId]: step }
        writeLocal(next)
        return next
      })
      if (userId) void sendProgress(lessonId, step)
    },
    [userId],
  )

  return { progress, save }
}

function sendProgress(lessonId: string, step: number) {
  return fetch(`/api/lessons/${encodeURIComponent(lessonId)}/progress`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ step }),
  }).catch(() => null)
}
