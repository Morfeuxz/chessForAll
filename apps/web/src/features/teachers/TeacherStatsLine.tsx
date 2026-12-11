import type { TeacherStats } from '@chessforall/shared'
import { useTranslation } from 'react-i18next'

/** "12 aulas · 9,5 h · ★ 4,8 (6)": what a teacher has given so far. */
export function TeacherStatsLine({ stats }: { stats: TeacherStats }) {
  const { t, i18n } = useTranslation()
  const number = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 1 })
  const parts = [t('teachers.stats.classes', { count: stats.classes }), t('teachers.stats.hours', { hours: number(stats.hours) })]
  return (
    <p className="text-xs text-text-muted">
      {parts.join(' · ')}
      {' · '}
      {stats.rating === null ? (
        t('teachers.stats.noReviews')
      ) : (
        <span title={t('teachers.stats.ratingTitle')}>
          <span className="text-amber-500">★</span> {number(stats.rating)} ({t('teachers.stats.reviews', { count: stats.reviews })})
        </span>
      )}
    </p>
  )
}
