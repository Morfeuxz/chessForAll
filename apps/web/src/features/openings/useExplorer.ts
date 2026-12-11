import { type ExplorerResponse, positionKey } from '@chessforall/shared'
import { useEffect, useState } from 'react'

const cache = new Map<string, ExplorerResponse>()

export type ExplorerState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: ExplorerResponse }

/** What the platform's games played from a position (GET /api/openings), cached per position. */
export function useExplorer(fen: string | null): ExplorerState {
  const key = fen ? positionKey(fen) : null
  const [state, setState] = useState<{ key: string | null; value: ExplorerState }>({ key: null, value: { status: 'loading' } })

  useEffect(() => {
    if (!fen || !key || cache.has(key)) return
    const controller = new AbortController()
    fetch(`/api/openings?fen=${encodeURIComponent(fen)}`, { signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<ExplorerResponse>) : Promise.reject(new Error())))
      .then(
        (data) => {
          cache.set(key, data)
          setState({ key, value: { status: 'ready', data } })
        },
        () => !controller.signal.aborted && setState({ key, value: { status: 'error' } }),
      )
    return () => controller.abort()
  }, [fen, key])

  if (!key) return { status: 'loading' }
  const cached = cache.get(key)
  if (cached) return { status: 'ready', data: cached }
  return state.key === key ? state.value : { status: 'loading' }
}
