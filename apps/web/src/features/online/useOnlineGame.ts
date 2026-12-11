import type {
  Ack,
  ApiError,
  ChatMessage,
  ClientToServerEvents,
  Color,
  GameState,
  ServerToClientEvents,
} from '@chessforall/shared'
import { Chess, type Move, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { BoardGame } from '../local-game/ChessBoard'
import type { MoveRequest } from '../local-game/useLocalGame'
import type { ClockSnapshot } from './clock'

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>
type AckResult<T> = Parameters<Ack<T>>[0]

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

function replay(state: GameState): { chess: Chess; history: Move[] } {
  const chess = new Chess(state.initialFen)
  for (const uci of state.moves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) })
  }
  return { chess, history: chess.history({ verbose: true }) }
}

/**
 * An online game over Socket.IO. The server decides everything; moves are shown
 * right away (optimistic) and the game is reloaded if the server refuses one.
 */
export function useOnlineGame(gameId: string, userId: string | null) {
  const [state, setState] = useState<GameState | null>(null)
  const [snapshot, setSnapshot] = useState<ClockSnapshot | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [connection, setConnection] = useState<ConnectionStatus>('connecting')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const socketRef = useRef<GameSocket | null>(null)

  const applyState = useCallback((next: GameState) => {
    setState(next)
    if (next.clock) setSnapshot({ clock: next.clock, receivedAt: performance.now() })
  }, [])

  // One socket per game page and user (the session cookie goes with the handshake).
  useEffect(() => {
    const socket: GameSocket = io({ transports: ['websocket'] })
    socketRef.current = socket

    const join = () =>
      socket.emit('game:join', { gameId }, (result: AckResult<GameState>) => {
        if (result.ok) {
          setError(null)
          applyState(result.data)
          // Only the players get the chat; for spectators this answers "unauthorized".
          socket.emit('chat:history', { gameId }, (history: AckResult<ChatMessage[]>) => {
            if (history.ok) setMessages(history.data)
          })
        } else setError(result.error)
      })

    socket.on('connect', () => {
      setConnection('connected')
      join()
    })
    socket.on('disconnect', () => setConnection('disconnected'))
    socket.on('game:state', (next) => next.id === gameId && applyState(next))
    socket.on('game:move', (event) => {
      if (event.gameId !== gameId) return
      setState((current) => {
        if (!current) return current
        if (event.ply === current.moves.length + 1) {
          return { ...current, moves: [...current.moves, event.uci], fen: event.fen, drawOffer: null }
        }
        if (event.ply === current.moves.length) return current // our own move, already shown
        join() // out of sync: reload everything
        return current
      })
      if (event.clock) setSnapshot({ clock: event.clock, receivedAt: performance.now() })
    })
    socket.on('chat:message', (message) => {
      if (message.gameId !== gameId) return
      setMessages((current) => (current.some((m) => m.id === message.id) ? current : [...current, message]))
    })
    socket.on('game:draw-offer', (event) => {
      if (event.gameId === gameId) setState((s) => (s ? { ...s, drawOffer: event.by } : s))
    })
    socket.on('game:over', (event) => {
      if (event.gameId !== gameId) return
      setState((s) => (s ? { ...s, status: event.status, result: event.result, winner: event.winner, drawOffer: null } : s))
      setSnapshot((snap) => (snap ? { ...snap, clock: { ...snap.clock, running: false } } : snap))
      join() // final clocks and position
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [gameId, userId, applyState])

  const { chess, history } = useMemo(
    () => (state ? replay(state) : { chess: new Chess(), history: [] as Move[] }),
    [state],
  )

  const myColor: Color | null =
    state && userId ? (state.white?.id === userId ? 'white' : state.black?.id === userId ? 'black' : null) : null
  const turn: Color = chess.turn() === 'w' ? 'white' : 'black'
  const over = state ? !['waiting', 'started'].includes(state.status) : false

  const send = useCallback(
    (event: 'game:resign' | 'game:draw-offer' | 'game:draw-decline' | 'game:abort') => {
      // These four events share one signature: ({ gameId }, ack).
      const emit = socketRef.current?.emit.bind(socketRef.current) as
        | ((e: typeof event, payload: { gameId: string }, ack: Ack) => void)
        | undefined
      emit?.(event, { gameId }, (result) => {
        if (!result.ok) setError(result.error)
      })
    },
    [gameId],
  )

  const play = useCallback(
    (request: MoveRequest): boolean => {
      if (!state || state.status !== 'started' || myColor !== turn) return false
      const legal = chess.moves({ square: request.from, verbose: true }).some((m) => m.to === request.to)
      if (!legal) return false
      const uci = `${request.from}${request.to}${request.promotion ?? ''}`
      const ply = state.moves.length
      setState({ ...state, moves: [...state.moves, uci] })
      socketRef.current?.emit('game:move', { gameId, uci, ply }, (result: AckResult<undefined>) => {
        if (result.ok) return
        setError(result.error)
        socketRef.current?.emit('game:join', { gameId }, (again: AckResult<GameState>) => {
          if (again.ok) applyState(again.data)
        })
      })
      return true
    },
    [state, myColor, turn, chess, gameId, applyState],
  )

  /** Sends a chat message; answers the error, or null when it was accepted. */
  const sendChat = useCallback(
    (text: string) =>
      new Promise<ApiError | null>((resolve) => {
        const socket = socketRef.current
        if (!socket?.connected) {
          resolve({ code: 'internal', message: 'Not connected' })
          return
        }
        socket.emit('chat:send', { gameId, text }, (result: AckResult<undefined>) => resolve(result.ok ? null : result.error))
      }),
    [gameId],
  )

  const board: BoardGame = {
    fen: chess.fen(),
    turn,
    inCheck: chess.inCheck(),
    history,
    outcome: over,
    play,
    needsPromotion: (from: Square, to: Square) =>
      chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined),
    legalTargets: (from: Square) => chess.moves({ square: from, verbose: true }).map((m) => m.to),
    pieceAt: (square: Square) => chess.get(square),
  }

  return {
    state,
    board,
    history,
    snapshot,
    myColor,
    turn,
    over,
    error,
    connection,
    messages,
    sendChat,
    resign: () => send('game:resign'),
    offerDraw: () => send('game:draw-offer'),
    declineDraw: () => send('game:draw-decline'),
    abort: () => send('game:abort'),
  }
}
