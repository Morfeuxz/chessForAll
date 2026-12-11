import type { PublicProfileResponse } from '@chessforall/shared'
import { useTranslation } from 'react-i18next'

/** Volunteer teacher badge, bio and languages on a public profile. */
export function TeacherBadge({ teacher }: { teacher: NonNullable<PublicProfileResponse['teacher']> }) {
  const { t, i18n } = useTranslation()
  const since = new Date(teacher.since).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })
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
    </section>
  )
}
