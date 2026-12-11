import type { ClassReview, PublicProfileResponse } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchTeacherReviews } from '../classes/api'
import { TeacherStatsLine } from './TeacherStatsLine'

/** Volunteer teacher badge, bio, languages, what they have taught and the latest reviews. */
export function TeacherBadge({ username, teacher }: { username: string; teacher: NonNullable<PublicProfileResponse['teacher']> }) {
  const { t, i18n } = useTranslation()
  const [reviews, setReviews] = useState<ClassReview[] | null>(null)
  const since = new Date(teacher.since).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })

  useEffect(() => {
    let cancelled = false
    void fetchTeacherReviews(username).then((list) => !cancelled && setReviews(list))
    return () => {
      cancelled = true
    }
  }, [username])

  const written = reviews?.filter((r) => r.comment) ?? []
  return (
    <section aria-label={t('teachers.badge')} className="flex flex-col gap-1 rounded-lg bg-surface-muted p-3 text-sm">
      <p>
        <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">{t('teachers.badge')}</span>
        <span className="text-text-muted">{t('teachers.since', { date: since })}</span>
      </p>
      <p>{teacher.bio}</p>
      <p className="text-xs text-text-muted">
        {t('teachers.languagesLabel')}: {teacher.languages.map((l) => t(`teachers.language.${l}`)).join(', ')}
      </p>
      <TeacherStatsLine stats={teacher.stats} />
      {written.length > 0 && (
        <div className="mt-2 flex flex-col gap-1">
          <h2 className="text-xs font-semibold text-text-muted">{t('teachers.reviewsTitle')}</h2>
          <ul className="flex flex-col gap-1">
            {written.slice(0, 5).map((r) => (
              <li key={`${r.createdAt}-${r.classTitle}`} className="rounded-md bg-surface p-2">
                <span className="text-amber-500" aria-label={t('classes.review.stars', { count: r.rating })}>
                  {'★'.repeat(r.rating)}
                </span>{' '}
                <span className="text-xs text-text-muted">{r.classTitle}</span>
                <p>{r.comment}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
