import { findLesson, type Lesson, LESSONS } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { COACH_CHARACTERS } from '../features/coach/characters'
import { CoachBubble } from '../features/coach/CoachBubble'
import { lessonLanguage } from '../features/lessons/language'
import { useLessonProgress } from '../features/lessons/progress'
import { useLessonStep } from '../features/lessons/useLessonStep'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { NotFoundPage } from './NotFoundPage'

/** /aprender/:id: one lesson, step by step. */
export function LessonPage() {
  const { id } = useParams()
  const lesson = id ? findLesson(id) : undefined
  if (!lesson) return <NotFoundPage />
  return <LessonView key={lesson.id} lesson={lesson} />
}

function nextLesson(lesson: Lesson): Lesson | undefined {
  const same = LESSONS.filter((l) => l.level === lesson.level).sort((a, b) => a.order - b.order)
  return same.find((l) => l.order > lesson.order)
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const { t, i18n } = useTranslation()
  const lang = lessonLanguage(i18n.language)
  const { progress, save } = useLessonProgress()
  const total = lesson.steps.length
  const [index, setIndex] = useState(() => {
    const saved = progress[lesson.id] ?? 0
    return saved >= total ? 0 : saved
  })
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    document.title = `${lesson.title[lang]} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [lesson, lang])

  function advance() {
    save(lesson.id, index + 1)
    if (index + 1 >= total) setFinished(true)
    else setIndex(index + 1)
  }

  const next = nextLesson(lesson)

  return (
    <Container className="py-6 sm:py-10">
      {finished ? (
        <Card className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-extrabold">{t('learn.finished')}</h1>
          <p className="text-text-muted">{t('learn.finishedText', { title: lesson.title[lang] })}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {next && <Button to={`/aprender/${next.id}`}>{t('learn.nextLesson', { title: next.title[lang] })}</Button>}
            <Button to="/aprender" variant="secondary">
              {t('learn.backToTracks')}
            </Button>
          </div>
        </Card>
      ) : (
        <StepView key={index} lesson={lesson} index={index} onDone={advance} onBack={() => setIndex(Math.max(0, index - 1))} />
      )}
    </Container>
  )
}

function StepView({ lesson, index, onDone, onBack }: { lesson: Lesson; index: number; onDone: () => void; onBack: () => void }) {
  const { t, i18n } = useTranslation()
  const lang = lessonLanguage(i18n.language)
  const step = lesson.steps[index]!
  const { board, status, hint, showHint, retry, moved, coachThinking } = useLessonStep(step)
  const orientation = step.fen.split(' ')[1] === 'b' ? 'black' : 'white'
  const arrows = (step.arrows ?? []).map(([startSquare, endSquare]) => ({ startSquare, endSquare, color: 'rgba(34, 139, 34, 0.75)' }))
  const highlights = hint ? [hint] : (step.highlights ?? [])
  const interactive = step.goal.kind !== 'read'
  const coach = step.coach
  const coachMessage = coach
    ? ((status === 'done' && interactive ? coach.right : status === 'wrong' ? coach.wrong : undefined) ?? coach.say)[lang]
    : null

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,78vh)] flex-col gap-3">
        {coachMessage && (
          <CoachBubble
            character={COACH_CHARACTERS[0]}
            name={t(`coach.characters.${COACH_CHARACTERS[0].id}.name`)}
            message={coachThinking ? t('learn.coachThinking') : coachMessage}
            quality={null}
          />
        )}
        <ChessBoard
          game={board}
          orientation={orientation}
          playerSide={orientation}
          disabled={!interactive}
          arrows={arrows}
          highlights={highlights}
        />
      </div>
      <Card className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            {t(`learn.level.${lesson.level}`)} · {t('learn.stepOf', { step: index + 1, total: lesson.steps.length })}
          </p>
          <h1 className="text-xl font-extrabold">{lesson.title[lang]}</h1>
        </div>
        <p className="leading-relaxed">{step.text[lang]}</p>

        <div aria-live="polite" className="min-h-6 text-sm font-semibold">
          {status === 'wrong' && <p className="text-red-600 dark:text-red-400">{t('learn.wrong')}</p>}
          {status === 'done' && interactive && <p className="text-primary">{t('learn.right')}</p>}
          {status === 'playing' && interactive && <p className="text-text-muted">{t(`learn.goal.${step.goal.kind}`)}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          {status === 'done' ? (
            <Button onClick={onDone}>{index + 1 >= lesson.steps.length ? t('learn.finish') : t('learn.continue')}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={showHint}>
                {t('learn.hint')}
              </Button>
              {moved && (
                <Button variant="secondary" onClick={retry}>
                  {t('learn.retry')}
                </Button>
              )}
            </>
          )}
          {index > 0 && (
            <Button variant="secondary" onClick={onBack}>
              {t('learn.previous')}
            </Button>
          )}
        </div>
        <Button to="/aprender" variant="secondary" size="sm">
          {t('learn.backToTracks')}
        </Button>
      </Card>
    </div>
  )
}
