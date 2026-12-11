import { LESSON_LEVELS, LESSONS } from '@chessforall/shared'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Card, Container } from '../components/ui'
import { lessonLanguage } from '../features/lessons/language'
import { useLessonProgress } from '../features/lessons/progress'

/** /aprender: the lesson tracks by level, with the progress of each lesson. */
export function LearnPage() {
  const { t, i18n } = useTranslation()
  const lang = lessonLanguage(i18n.language)
  const { progress } = useLessonProgress()

  useEffect(() => {
    document.title = `${t('pages.learn.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  return (
    <Container className="flex flex-col gap-8 py-8 sm:py-12">
      <div>
        <h1 className="text-3xl font-extrabold">{t('learn.title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('learn.intro')}</p>
      </div>

      {LESSON_LEVELS.map((level) => {
        const lessons = LESSONS.filter((l) => l.level === level).sort((a, b) => a.order - b.order)
        if (lessons.length === 0) return null
        const done = lessons.filter((l) => (progress[l.id] ?? 0) >= l.steps.length).length
        return (
          <section key={level} aria-labelledby={`level-${level}`} className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id={`level-${level}`} className="text-xl font-bold">
                {t(`learn.level.${level}`)}
              </h2>
              <span className="text-sm text-text-muted">{t('learn.levelProgress', { done, total: lessons.length })}</span>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {lessons.map((lesson) => {
                const step = Math.min(progress[lesson.id] ?? 0, lesson.steps.length)
                const complete = step >= lesson.steps.length
                return (
                  <li key={lesson.id}>
                    <Link to={`/aprender/${lesson.id}`} className="block h-full rounded-xl focus-visible:outline-2">
                      <Card className="flex h-full flex-col gap-2 transition hover:border-primary">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold">{lesson.title[lang]}</h3>
                          {complete && (
                            <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">
                              {t('learn.done')}
                            </span>
                          )}
                        </div>
                        <p className="flex-1 text-sm text-text-muted">{lesson.summary[lang]}</p>
                        <div
                          className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={lesson.steps.length}
                          aria-valuenow={step}
                          aria-label={t('learn.steps', { done: step, total: lesson.steps.length })}
                        >
                          <div className="h-full bg-primary" style={{ width: `${(step / lesson.steps.length) * 100}%` }} />
                        </div>
                        <span className="text-xs text-text-muted">{t('learn.steps', { done: step, total: lesson.steps.length })}</span>
                      </Card>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      <section className="grid gap-3 sm:grid-cols-3">
        <Link to="/puzzles" className="rounded-xl">
          <Card className="h-full hover:border-primary">
            <h2 className="font-bold">{t('learn.morePuzzles')}</h2>
            <p className="text-sm text-text-muted">{t('learn.morePuzzlesText')}</p>
          </Card>
        </Link>
        <Link to="/aberturas" className="rounded-xl">
          <Card className="h-full hover:border-primary">
            <h2 className="font-bold">{t('learn.moreOpenings')}</h2>
            <p className="text-sm text-text-muted">{t('learn.moreOpeningsText')}</p>
          </Card>
        </Link>
        <Link to="/professores" className="rounded-xl">
          <Card className="h-full hover:border-primary">
            <h2 className="font-bold">{t('learn.teachers')}</h2>
            <p className="text-sm text-text-muted">{t('learn.teachersText')}</p>
          </Card>
        </Link>
      </section>
    </Container>
  )
}
