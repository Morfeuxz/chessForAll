import { type LessonStep, lessonHint, lessonReply, lessonVerdict, withTurn } from '@chessforall/shared'
import { Chess, type Move, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardGame } from '../local-game/ChessBoard'
import type { MoveRequest } from '../local-game/useLocalGame'

/** Delay before the site's answer and before a wrong move is taken back. */
export const LESSON_DELAY_MS = 500

export type StepStatus = 'playing' | 'wrong' | 'done'

const toUci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

/**
 * Position after the moves, and the last move for the highlight. In `reach`
 * steps the student keeps the move (the other side passes).
 */
export function positionOf(step: LessonStep, moves: readonly string[]): { chess: Chess; last: Move | null } {
  const student = step.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  let chess = new Chess(step.fen)
  let last: Move | null = null
  for (const uci of moves) {
    last = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (step.goal.kind === 'reach') chess = new Chess(withTurn(chess.fen(), student))
  }
  return { chess, last }
}

/** One step of a lesson on the board. */
export function useLessonStep(step: LessonStep) {
  const [moves, setMoves] = useState<string[]>([])
  const [status, setStatus] = useState<StepStatus>(step.goal.kind === 'read' ? 'done' : 'playing')
  const [hint, setHint] = useState<Square | null>(null)
  const [wrongMove, setWrongMove] = useState<string | null>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((id) => window.clearTimeout(id))
  }, [])
  const later = useCallback((fn: () => void) => {
    timers.current.push(window.setTimeout(fn, LESSON_DELAY_MS))
  }, [])

  const shown = useMemo(() => (wrongMove ? [...moves, wrongMove] : moves), [moves, wrongMove])
  const { chess, last } = useMemo(() => positionOf(step, shown), [step, shown])
  const history = useMemo(() => (last ? [last] : []), [last])
  const waiting = step.goal.kind === 'line' && moves.length % 2 === 1

  const play = useCallback(
    (request: MoveRequest): boolean => {
      if (status !== 'playing' || waiting || wrongMove) return false
      const legal = chess
        .moves({ square: request.from, verbose: true })
        .find((m) => m.to === request.to && (m.promotion ?? undefined) === request.promotion)
      if (!legal) return false
      const uci = toUci(legal)
      const next = [...moves, uci]
      const verdict = lessonVerdict(step, next)
      setHint(null)
      if (verdict === 'wrong') {
        setWrongMove(uci)
        setStatus('wrong')
        later(() => {
          setWrongMove(null)
          setStatus('playing')
        })
        return true
      }
      setMoves(next)
      if (verdict === 'done') {
        setStatus('done')
        return true
      }
      const reply = lessonReply(step, next)
      if (reply) later(() => setMoves((current) => [...current, reply]))
      return true
    },
    [status, waiting, wrongMove, chess, moves, step, later],
  )

  const showHint = useCallback(() => {
    const move = lessonHint(step, moves)
    if (move) setHint(move.slice(0, 2) as Square)
    else if (step.goal.kind === 'reach') {
      const square = moves.at(-1)?.slice(2, 4) ?? step.goal.from
      setHint(square as Square)
    }
  }, [step, moves])

  const retry = useCallback(() => {
    setMoves([])
    setHint(null)
    setStatus(step.goal.kind === 'read' ? 'done' : 'playing')
  }, [step])

  const board: BoardGame = {
    fen: chess.fen(),
    turn: chess.turn() === 'w' ? 'white' : 'black',
    inCheck: chess.inCheck(),
    history,
    outcome: status === 'done' ? 'done' : null,
    play,
    needsPromotion: (from, to) => chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined),
    legalTargets: (from) => chess.moves({ square: from, verbose: true }).map((m) => m.to),
    pieceAt: (square) => chess.get(square),
  }

  return { board, status, hint, showHint, retry, moved: moves.length > 0 }
}
