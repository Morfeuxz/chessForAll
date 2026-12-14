import { Chess } from 'chess.js'

export const LESSON_LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type LessonLevel = (typeof LESSON_LEVELS)[number]

/** Languages the lessons are written in (same as the site). */
export type LessonLanguage = 'pt-BR' | 'en'
export type LocalizedText = Record<LessonLanguage, string>

/** What the student has to do in a step. */
export type LessonGoal =
  /** Only read; the board shows the position. */
  | { kind: 'read' }
  /**
   * Play one of these lines, in UCI. The student plays moves 0, 2, 4...; the
   * site answers with moves 1, 3... of the first line that matches so far.
   * A different move that gives checkmate at the end also counts.
   */
  | { kind: 'line'; lines: string[][] }
  /** Give checkmate in one move, with any move. */
  | { kind: 'mate' }
  /**
   * Take the piece on `from` to each square of `targets`, in order. Only the
   * student moves (the other side passes), so the piece may take several moves.
   */
  | { kind: 'reach'; from: string; targets: string[] }
  /**
   * Play the position out against the coach (Stockfish at `level`, 1 to 8) and
   * give checkmate. The coach answers every move; a move that ends the game
   * any other way (stalemate, a draw) is taken back.
   */
  | { kind: 'beatCoach'; level: number }

/** What the coach says in a step (/treinador's coach, shown in a speech bubble). */
export interface LessonCoachLines {
  /** When the step starts. */
  say: LocalizedText
  /** When the step is solved; without it the usual "right" message shows. */
  right?: LocalizedText
  /** After a wrong move. */
  wrong?: LocalizedText
}

export interface LessonStep {
  /** Position shown, in FEN; the side to move is the student. */
  fen: string
  text: LocalizedText
  goal: LessonGoal
  /** Squares to point out on the board. */
  highlights?: string[]
  /** Arrows on the board, as [from, to] pairs. */
  arrows?: [string, string][]
  /** The coach's lines for this step (task C4.6). */
  coach?: LessonCoachLines
}

export interface Lesson {
  /** Short and stable: progress is saved under it. Letters, digits and "-". */
  id: string
  level: LessonLevel
  /** Position inside its level, from 1. */
  order: number
  title: LocalizedText
  summary: LocalizedText
  steps: LessonStep[]
}

/** How far a member got in a lesson. */
export interface LessonProgress {
  lessonId: string
  /** Steps finished, from 0 to the lesson's step count. */
  step: number
  completed: boolean
}

/** GET /api/lessons/progress */
export interface LessonProgressResponse {
  progress: LessonProgress[]
}

/** PUT /api/lessons/:id/progress */
export interface LessonProgressRequest {
  step: number
}

export type LessonVerdict = 'correct' | 'wrong' | 'done'

const uciOf = (move: { from: string; to: string; promotion?: string }) => move.from + move.to + (move.promotion ?? '')

function play(chess: Chess, uci: string): boolean {
  try {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return true
  } catch {
    return false
  }
}

/** The same position with `color` to move (and no en passant), for steps where only the student moves. */
export function withTurn(fen: string, color: 'w' | 'b'): string {
  const fields = fen.split(' ')
  fields[1] = color
  fields[3] = '-'
  return fields.join(' ')
}

/**
 * Judges the moves the student played in a step (UCI, the site's answers
 * included for `line`): `correct` so far, `wrong`, or `done`.
 */
export function lessonVerdict(step: LessonStep, played: readonly string[]): LessonVerdict {
  const { goal } = step
  if (goal.kind === 'read') return 'done'
  if (played.length === 0) return 'correct'

  if (goal.kind === 'mate') {
    const chess = new Chess(step.fen)
    return played.length === 1 && play(chess, played[0]!) && chess.isCheckmate() ? 'done' : 'wrong'
  }

  if (goal.kind === 'line') {
    const matching = goal.lines.filter((line) => played.every((uci, i) => line[i] === uci))
    if (matching.some((line) => line.length <= played.length)) return 'done'
    if (matching.length > 0) return 'correct'
    // Another mate on the last move of a line is also right.
    const chess = new Chess(step.fen)
    if (!played.every((uci) => play(chess, uci))) return 'wrong'
    const before = played.slice(0, -1)
    const lastOfALine = goal.lines.some((line) => line.length === played.length && before.every((uci, i) => line[i] === uci))
    return lastOfALine && chess.isCheckmate() ? 'done' : 'wrong'
  }

  if (goal.kind === 'beatCoach') {
    const chess = new Chess(step.fen)
    if (!played.every((uci) => play(chess, uci))) return 'wrong'
    const studentMovedLast = played.length % 2 === 1
    if (chess.isCheckmate()) return studentMovedLast ? 'done' : 'wrong'
    return chess.isGameOver() ? 'wrong' : 'correct'
  }

  // reach: follow the piece; every move must be that piece's.
  const color = step.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  let fen = step.fen
  let square = goal.from
  let next = 0
  for (const uci of played) {
    if (uci.slice(0, 2) !== square) return 'wrong'
    let chess: Chess
    try {
      chess = new Chess(withTurn(fen, color))
    } catch {
      return 'wrong'
    }
    if (!play(chess, uci)) return 'wrong'
    fen = chess.fen()
    square = uci.slice(2, 4)
    if (square === goal.targets[next]) next += 1
    if (next === goal.targets.length) return 'done'
  }
  return 'correct'
}

/** The site's answer after the student's moves in a `line` step, or null when it is the student's turn or the line is over. */
export function lessonReply(step: LessonStep, played: readonly string[]): string | null {
  if (step.goal.kind !== 'line' || played.length % 2 === 0) return null
  const line = step.goal.lines.find((l) => played.every((uci, i) => l[i] === uci))
  return line?.[played.length] ?? null
}

/** A good move for a hint: the next move of the first matching line, the mate, or a step towards the target. */
export function lessonHint(step: LessonStep, played: readonly string[]): string | null {
  const { goal } = step
  if (goal.kind === 'line') return goal.lines.find((l) => played.every((uci, i) => l[i] === uci))?.[played.length] ?? null
  if (goal.kind === 'mate') {
    const chess = new Chess(step.fen)
    for (const move of chess.moves({ verbose: true })) {
      const probe = new Chess(step.fen)
      probe.move(move)
      if (probe.isCheckmate()) return uciOf(move)
    }
    return null
  }
  return null
}
