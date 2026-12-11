import {
  type Puzzle,
  type PuzzleAttemptResponse,
  puzzleVerdict,
  uciMove,
} from '@chessforall/shared'
import { Chess, type Move, type Square } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardGame } from '../local-game/ChessBoard'
import type { MoveRequest } from '../local-game/useLocalGame'

/**
 * - `playing`: the solver is still trying (also after a wrong move);
 * - `solved`: solved, with or without mistakes;
 * - `shown`: the solution was shown.
 */
export type PuzzleStatus = 'playing' | 'solved' | 'shown'

/** Delay before the opponent's moves are played, so the solver sees them. */
export const REPLY_DELAY_MS = 500

export const toUci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

/** Side the solver plays: the side to move after the opponent's first move. */
export function solverColor(puzzle: Pick<Puzzle, 'fen' | 'moves'>): 'white' | 'black' {
  const chess = new Chess(puzzle.fen)
  chess.move(uciMove(puzzle.moves[0]!))
  return chess.turn() === 'w' ? 'white' : 'black'
}

/** Position after these moves from the puzzle's FEN. */
export function positionAfter(fen: string, line: readonly string[]): Chess {
  const chess = new Chess(fen)
  for (const uci of line) chess.move(uciMove(uci))
  return chess
}

/**
 * One puzzle on the board. `line` holds the moves on the board (the opponent's
 * first move, then the solver's moves and the replies); `played` holds only
 * the solver's moves that were right, as the server judges them. The first
 * mistake, a hint or showing the solution ends the attempt as failed; the
 * attempt is sent to the server once.
 */
export function usePuzzle(puzzle: Puzzle, send: (moves: string[]) => Promise<PuzzleAttemptResponse | null>) {
  const [line, setLine] = useState<string[]>([])
  const [played, setPlayed] = useState<string[]>([])
  const [status, setStatus] = useState<PuzzleStatus>('playing')
  const [mistake, setMistake] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [hint, setHint] = useState<Square | null>(null)
  const [result, setResult] = useState<PuzzleAttemptResponse | null>(null)
  const sent = useRef(false)
  const timers = useRef<number[]>([])

  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((id) => window.clearTimeout(id))
  }, [])

  // The opponent's first move, after a short pause.
  useEffect(() => {
    later(REPLY_DELAY_MS, () => setLine([puzzle.moves[0]!]))
  }, [puzzle, later])

  const submit = useCallback(
    (moves: string[]) => {
      if (sent.current) return
      sent.current = true
      void send(moves).then((response) => setResult(response))
    },
    [send],
  )

  const chess = useMemo(() => positionAfter(puzzle.fen, mistake ? [...line, mistake] : line), [puzzle.fen, line, mistake])
  const solver = useMemo(() => solverColor(puzzle), [puzzle])
  const ready = line.length > 0 && line.length % 2 === 1 && mistake === null
  const history: Move[] = useMemo(() => chess.history({ verbose: true }), [chess])

  const fail = useCallback(
    (moves: string[]) => {
      if (failed) return
      setFailed(true)
      submit(moves)
    },
    [failed, submit],
  )

  const play = useCallback(
    (request: MoveRequest): boolean => {
      if (status !== 'playing' || !ready) return false
      const legal = chess.moves({ square: request.from, verbose: true }).find(
        (m) => m.to === request.to && (m.promotion ?? undefined) === request.promotion,
      )
      if (!legal) return false
      const uci = toUci(legal)
      const verdict = puzzleVerdict(puzzle, [...played, uci])
      setHint(null)
      if (verdict === 'wrong') {
        // Show the wrong move for a moment, then take it back.
        setMistake(uci)
        fail([...played, uci])
        later(REPLY_DELAY_MS + 300, () => setMistake(null))
        return true
      }
      const nextPlayed = [...played, uci]
      setPlayed(nextPlayed)
      setLine((current) => [...current, uci])
      if (verdict === 'solved') {
        setStatus('solved')
        if (!failed) submit(nextPlayed)
        return true
      }
      const reply = puzzle.moves[line.length + 1]
      if (reply) later(REPLY_DELAY_MS, () => setLine((current) => [...current, reply]))
      return true
    },
    [status, ready, chess, puzzle, played, line.length, fail, failed, submit, later],
  )

  /** Marks the piece to move. Counts as a mistake. */
  const showHint = useCallback(() => {
    const next = puzzle.moves[line.length]
    if (!ready || !next) return
    setHint(next.slice(0, 2) as Square)
    fail(played)
  }, [puzzle.moves, line.length, ready, fail, played])

  /** Plays the rest of the solution, one move at a time. Counts as a mistake. */
  const showSolution = useCallback(() => {
    if (status !== 'playing' || line.length === 0) return
    fail(played)
    setStatus('shown')
    setHint(null)
    setMistake(null)
    const rest = puzzle.moves.slice(line.length)
    rest.forEach((uci, i) => later((i + 1) * REPLY_DELAY_MS, () => setLine((current) => [...current, uci])))
  }, [status, line.length, puzzle.moves, fail, played, later])

  const board: BoardGame = {
    fen: chess.fen(),
    turn: chess.turn() === 'w' ? 'white' : 'black',
    inCheck: chess.inCheck(),
    history,
    outcome: status === 'playing' ? null : status,
    play,
    needsPromotion: (from, to) =>
      chess.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion !== undefined),
    legalTargets: (from) => chess.moves({ square: from, verbose: true }).map((m) => m.to),
    pieceAt: (square) => chess.get(square),
  }

  return { board, solver, status, failed, mistake, hint, ready, result, showHint, showSolution }
}
