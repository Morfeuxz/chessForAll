import { Chess, validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { LESSONS, findLesson } from './lessonContent.ts'
import { LESSON_LEVELS, type LessonStep, lessonHint, lessonReply, lessonVerdict } from './lessons.ts'

const mateStep: LessonStep = { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', text: { 'pt-BR': '', en: '' }, goal: { kind: 'mate' } }
const lineStep: LessonStep = {
  fen: 'r6k/6pp/p6N/8/2Q5/8/5PPP/6K1 w - - 0 1',
  text: { 'pt-BR': '', en: '' },
  goal: { kind: 'line', lines: [['c4g8', 'a8g8', 'h6f7']] },
}
const reachStep: LessonStep = {
  fen: '4k3/8/8/R7/8/8/8/4K3 w - - 0 1',
  text: { 'pt-BR': '', en: '' },
  goal: { kind: 'reach', from: 'a5', targets: ['h5', 'h1'] },
}

const coachStep: LessonStep = {
  fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
  text: { 'pt-BR': '', en: '' },
  goal: { kind: 'beatCoach', level: 8 },
}

describe('lessonVerdict', () => {
  it('plays a position out against the coach until mate', () => {
    expect(lessonVerdict(coachStep, ['g1g2'])).toBe('correct')
    expect(lessonVerdict(coachStep, ['g1g2', 'h8h7'])).toBe('correct')
    expect(lessonVerdict(coachStep, ['g1g7'])).toBe('done')
    // Qg6 stalemates the black king.
    expect(lessonVerdict(coachStep, ['g1g6'])).toBe('wrong')
    expect(lessonVerdict(coachStep, ['g1g9'])).toBe('wrong')
    expect(lessonReply(coachStep, ['g1g2'])).toBeNull()
  })

  it('accepts any mate in a mate step', () => {
    expect(lessonVerdict(mateStep, [])).toBe('correct')
    expect(lessonVerdict(mateStep, ['a1a8'])).toBe('done')
    expect(lessonVerdict(mateStep, ['a1a7'])).toBe('wrong')
  })

  it('follows a line, with the site answering', () => {
    expect(lessonVerdict(lineStep, ['c4g8'])).toBe('correct')
    expect(lessonReply(lineStep, ['c4g8'])).toBe('a8g8')
    expect(lessonReply(lineStep, ['c4g8', 'a8g8'])).toBeNull()
    expect(lessonVerdict(lineStep, ['c4g8', 'a8g8', 'h6f7'])).toBe('done')
    expect(lessonVerdict(lineStep, ['c4c8'])).toBe('wrong')
    expect(lessonHint(lineStep, ['c4g8', 'a8g8'])).toBe('h6f7')
  })

  it('takes a piece through the targets in order, in as many moves as needed', () => {
    expect(lessonVerdict(reachStep, ['a5h5'])).toBe('correct')
    expect(lessonVerdict(reachStep, ['a5h5', 'h5h1'])).toBe('done')
    expect(lessonVerdict(reachStep, ['a5a2', 'a2h2'])).toBe('correct')
    expect(lessonVerdict(reachStep, ['a5a2', 'a2h2', 'h2h5', 'h5h1'])).toBe('done')
    expect(lessonVerdict(reachStep, ['e1e2'])).toBe('wrong')
    expect(lessonVerdict(reachStep, ['a5b6'])).toBe('wrong')
  })

  it('gives the mating move as a hint', () => {
    expect(lessonHint(mateStep, [])).toBe('a1a8')
  })
})

describe('LESSONS', () => {
  it('have unique ids and consecutive orders per level', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
    for (const level of LESSON_LEVELS) {
      const orders = LESSONS.filter((l) => l.level === level).map((l) => l.order).sort((a, b) => a - b)
      expect(orders).toEqual(orders.map((_, i) => i + 1))
    }
    expect(findLesson('goal-checkmate')?.level).toBe('beginner')
  })

  for (const lesson of LESSONS) {
    it(`${lesson.id}: every step can be solved`, () => {
      expect(lesson.id).toMatch(/^[a-z0-9-]+$/)
      expect(lesson.steps.length).toBeGreaterThan(0)
      for (const [i, step] of lesson.steps.entries()) {
        const where = `${lesson.id} step ${i + 1}`
        expect(validateFen(step.fen).ok, where).toBe(true)
        expect(step.text['pt-BR'].length, where).toBeGreaterThan(0)
        expect(step.text.en.length, where).toBeGreaterThan(0)
        if (step.coach) {
          for (const text of [step.coach.say, step.coach.right, step.coach.wrong]) {
            if (text) expect(text['pt-BR'].length > 0 && text.en.length > 0, where).toBe(true)
          }
        }
        const { goal } = step
        if (goal.kind === 'line') {
          for (const line of goal.lines) expect(lessonVerdict(step, line), `${where}: ${line.join(' ')}`).toBe('done')
        } else if (goal.kind === 'mate') {
          const hint = lessonHint(step, [])
          expect(hint, where).not.toBeNull()
          expect(lessonVerdict(step, [hint!]), where).toBe('done')
        } else if (goal.kind === 'beatCoach') {
          const chess = new Chess(step.fen)
          expect(chess.isGameOver(), where).toBe(false)
          expect(goal.level >= 1 && goal.level <= 8, where).toBe(true)
          expect(step.coach, `${where}: a coach step needs coach lines`).toBeDefined()
        } else if (goal.kind === 'reach') {
          expect(new Chess(step.fen).get(goal.from as 'a1'), where).toBeTruthy()
          // The straight route: one move per target (true for rooks, bishops and queens).
          const route = goal.targets.map((target, j) => (j === 0 ? goal.from : goal.targets[j - 1]) + target)
          expect(lessonVerdict(step, route), where).toBe('done')
        }
      }
    })
  }
})
