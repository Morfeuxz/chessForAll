import type { Ack, ApiError, ClassMediaAccess, ClassroomState, ClientToServerEvents, ServerToClientEvents } from '@chessforall/shared'
import { Chess, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { BoardGame } from '../local-game/ChessBoard'
import type { MoveRequest } from '../local-game/useLocalGame'

type ClassSocket = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResult<T> = Parameters<Ack<T>>[0]

/** loading → in (in the room) | refused (with the reason) | closed (removed or class over). */
export type RoomStatus =
  | { kind: 'loading' }
  | { kind: 'in' }
  | { kind: 'refused'; code: string }
  | { kind: 'closed'; reason: 'removed' | 'ended' }

/** A class room over Socket.IO: the state from the server, and the actions. */
export function useClassroom(classId: string, username: string | null) {
  const [state, setState] = useState<ClassroomState | null>(null)
  const [status, setStatus] = useState<RoomStatus>({ kind: 'loading' })
  const socketRef = useRef<ClassSocket | null>(null)

  useEffect(() => {
    const socket: ClassSocket = io({ transports: ['websocket'] })
    socketRef.current = socket
    const join = () =>
      socket.emit('class:join', { classId }, (result: AckResult<ClassroomState>) => {
        if (result.ok) {
          setState(result.data)
          setStatus({ kind: 'in' })
        } else setStatus({ kind: 'refused', code: result.error.code })
      })
    socket.on('connect', join)
    socket.on('class:state', (next) => next.info.id === classId && setState(next))
    socket.on('class:closed', (event) => event.classId === classId && setStatus({ kind: 'closed', reason: event.reason }))
    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [classId])

  const send = useCallback(
    <K extends keyof ClientToServerEvents>(event: K, payload: object): Promise<ApiError | null> =>
      new Promise((resolve) => {
        const socket = socketRef.current
        if (!socket) return resolve({ code: 'internal', message: 'Not connected' })
        ;(socket.emit as (e: K, p: object, ack: (r: AckResult<undefined>) => void) => void)(event, { classId, ...payload }, (r) =>
          resolve(r.ok ? null : r.error),
        )
      }),
    [classId],
  )

  /** A LiveKit ticket for the class's voice and video (only for people in the room). */
  const requestMedia = useCallback(
    () =>
      new Promise<AckResult<ClassMediaAccess>>((resolve) => {
        const socket = socketRef.current
        if (!socket) return resolve({ ok: false, error: { code: 'internal', message: 'Not connected' } })
        socket.emit('class:media', { classId }, resolve)
      }),
    [classId],
  )

  const teacher = state !== null && username !== null && state.info.teacher.toLowerCase() === username.toLowerCase()
  const myTurn = teacher || (state?.turn != null && state.turn === username)
  const chess = useMemo(() => new Chess(state?.fen), [state?.fen])

  const board: BoardGame = {
    fen: chess.fen(),
    turn: chess.turn() === 'w' ? 'white' : 'black',
    inCheck: chess.inCheck(),
    history: state?.lastMove ? [state.lastMove] : [],
    outcome: null,
    play: (request: MoveRequest) => {
      if (!myTurn) return false
      const legal = chess.moves({ square: request.from, verbose: true }).find((m) => m.to === request.to && (m.promotion ?? undefined) === request.promotion)
      if (!legal) return false
      void send('class:move', { uci: legal.from + legal.to + (legal.promotion ?? '') })
      return true
    },
    needsPromotion: (from, to) => chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined),
    legalTargets: (from) => (myTurn ? chess.moves({ square: from, verbose: true }).map((m) => m.to) : []),
    pieceAt: (square: Square) => chess.get(square),
  }

  return {
    state,
    status,
    teacher,
    myTurn,
    board,
    chat: (text: string) => send('class:chat', { text }),
    setPosition: (fen: string) => send('class:position', { fen }),
    setArrows: (arrows: [string, string][]) => send('class:arrows', { arrows }),
    giveTurn: (user: string | null) => send('class:turn', { username: user }),
    kick: (user: string) => send('class:kick', { username: user }),
    end: () => send('class:end', {}),
    requestMedia,
  }
}
