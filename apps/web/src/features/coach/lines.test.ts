import { COACH_HINTS, COACH_REASONS, MOVE_QUALITIES } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import en from '../../locales/en.json'
import ptBR from '../../locales/pt-BR.json'
import { fill } from './say'

const VARIABLES = new Set(['piece', 'yourPiece', 'thePiece', 'square', 'best', 'moves', 'targets'])

function topics(): string[] {
  return [
    ...MOVE_QUALITIES.map((q) => `quality.${q}`),
    ...COACH_REASONS.map((r) => `reason.${r}`),
    'better',
    ...COACH_HINTS.map((h) => `hint.${h}`),
  ]
}

function lookup(root: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], root)
}

describe.each([
  ['pt-BR', ptBR],
  ['en', en],
])('coach lines in %s', (_, locale) => {
  it('have at least one sentence for every topic', () => {
    for (const topic of topics()) {
      const list = lookup(locale.coach.lines, topic)
      expect(Array.isArray(list) && list.length > 0, topic).toBe(true)
    }
  })

  it('only use known variables', () => {
    for (const topic of topics()) {
      for (const sentence of lookup(locale.coach.lines, topic) as string[]) {
        for (const [, name] of sentence.matchAll(/\{\{(\w+)\}\}/g)) expect(VARIABLES.has(name!), `${topic}: ${name}`).toBe(true)
      }
    }
  })
})

describe('fill', () => {
  it('fills variables and capitalizes the start', () => {
    expect(fill('{{thePiece}} em {{square}}.', { thePiece: 'o cavalo', square: 'f3' })).toBe('O cavalo em f3.')
  })
})
