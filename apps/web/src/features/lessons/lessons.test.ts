import { findLesson } from '@chessforall/shared'
import { describe, expect, it } from 'vitest'
import { lessonLanguage } from './language'
import { mergeProgress } from './progress'
import { positionOf } from './useLessonStep'

describe('mergeProgress', () => {
  it('keeps the furthest step of each lesson', () => {
    expect(mergeProgress({ a: 2, b: 1 }, { a: 1, b: 3, c: 1 })).toEqual({ a: 2, b: 3, c: 1 })
  })
})

describe('positionOf', () => {
  it('gives the move back to the student in reach steps', () => {
    const step = findLesson('rook-moves')!.steps[1]!
    const { chess, last } = positionOf(step, ['a5h5'])
    expect(chess.turn()).toBe('w')
    expect(chess.get('h5')).toMatchObject({ type: 'r', color: 'w' })
    expect(last).toMatchObject({ from: 'a5', to: 'h5' })
  })

  it('plays normally in line steps', () => {
    const step = findLesson('forks')!.steps[0]!
    expect(positionOf(step, ['b5c7']).chess.turn()).toBe('b')
  })
})

describe('lessonLanguage', () => {
  it('maps the site language to a lesson language', () => {
    expect(lessonLanguage('pt-BR')).toBe('pt-BR')
    expect(lessonLanguage('en')).toBe('en')
    expect(lessonLanguage('en-US')).toBe('en')
  })
})
