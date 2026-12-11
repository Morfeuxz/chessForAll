import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

type SeekSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export type SeekStatus = { kind: 'idle' } | { kind: 'seeking'; pool: string; since: number } | { kind: 'failed' }

/**
 * Waits in a matchmaking pool. The socket opens only while seeking; closing it
 * (cancel, leaving the page) takes the player out of the pool on the server.
 */
export function useSeek(onMatched: (gameId: string) => void) {
  const [status, setStatus] = useState<SeekStatus>({ kind: 'idle' })
  const socketRef = useRef<SeekSocket | null>(null)
  const matchedRef = useRef(onMatched)
  useEffect(() => {
    matchedRef.current = onMatched
  }, [onMatched])

  const close = useCallback(() => {
    socketRef.current?.disconnect()
    socketRef.current = null
  }, [])

  useEffect(() => close, [close])

  const start = useCallback(
    (pool: string) => {
      close()
      const socket: SeekSocket = io({ transports: ['websocket'] })
      socketRef.current = socket
      setStatus({ kind: 'seeking', pool, since: Date.now() })
      // Also after a reconnection: the server dropped the seek when the connection closed.
      socket.on('connect', () =>
        socket.emit('seek:start', { pool }, ((result) => {
          if (!result.ok) {
            close()
            setStatus({ kind: 'failed' })
          }
        }) as Ack),
      )
      socket.on('seek:matched', (event) => {
        close()
        setStatus({ kind: 'idle' })
        matchedRef.current(event.gameId)
      })
    },
    [close],
  )

  const cancel = useCallback(() => {
    socketRef.current?.emit('seek:cancel', {}, () => {})
    close()
    setStatus({ kind: 'idle' })
  }, [close])

  return { status, start, cancel }
}
