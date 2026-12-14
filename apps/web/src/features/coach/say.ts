import { type CoachLine, type PieceName, pickVariant } from '@chessforall/shared'
import type { TFunction } from 'i18next'

/**
 * Turns the coach's lines into sentences in the current language: picks one
 * variant of each topic (see packages/shared/src/coachComment.ts) and fills in
 * the variables. `seed` keeps the choice stable for the same move.
 */
export function sayLines(t: TFunction, lines: readonly CoachLine[], seed: number, language: string): string {
  return lines
    .map((line, index) => {
      const variants = t(`coach.lines.${line.key}`, { returnObjects: true }) as unknown
      const list = Array.isArray(variants) ? (variants as string[]) : []
      const template = list[pickVariant(list.length, seed + index * 7)] ?? ''
      return fill(template, varsFor(t, line, language))
    })
    .filter(Boolean)
    .join(' ')
}

function pieceWords(t: TFunction, piece: PieceName) {
  return {
    piece: t(`coach.pieces.${piece}.name`),
    yourPiece: t(`coach.pieces.${piece}.your`),
    thePiece: t(`coach.pieces.${piece}.the`),
  }
}

function varsFor(t: TFunction, line: CoachLine, language: string): Record<string, string> {
  const { piece, square, best, moves, targets } = line.vars
  return {
    ...(piece ? pieceWords(t, piece) : {}),
    ...(square ? { square } : {}),
    ...(best ? { best } : {}),
    ...(moves !== undefined ? { moves: String(moves) } : {}),
    ...(targets
      ? {
          targets: new Intl.ListFormat(language, { type: 'conjunction' }).format(
            targets.map((target) => t(`coach.pieces.${target}.name`)),
          ),
        }
      : {}),
  }
}

/** Replaces {{name}} with its value and makes the sentence start with a capital letter. */
export function fill(template: string, vars: Record<string, string>): string {
  const text = template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => vars[name] ?? match)
  return text.charAt(0).toLocaleUpperCase() + text.slice(1)
}
