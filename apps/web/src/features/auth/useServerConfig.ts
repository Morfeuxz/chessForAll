import type { ConfigResponse } from '@chessforall/shared'
import { useEffect, useState } from 'react'

let cached: Promise<ConfigResponse | null> | null = null

/** GET /api/config once per page load. Null while loading or when the server is unreachable. */
function fetchConfig(): Promise<ConfigResponse | null> {
  cached ??= fetch('/api/config')
    .then((r) => (r.ok ? (r.json() as Promise<ConfigResponse>) : null))
    .catch(() => null)
  return cached
}

export function useServerConfig() {
  const [state, setState] = useState<{ loading: boolean; config: ConfigResponse | null }>({
    loading: true,
    config: null,
  })
  useEffect(() => {
    let active = true
    void fetchConfig().then((config) => {
      if (active) setState({ loading: false, config })
    })
    return () => {
      active = false
    }
  }, [])
  return state
}
