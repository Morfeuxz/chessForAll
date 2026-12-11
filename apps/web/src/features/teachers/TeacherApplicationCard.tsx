import {
  TEACHER_BIO_MAX_LENGTH,
  TEACHER_BIO_MIN_LENGTH,
  TEACHER_LANGUAGES,
  type TeacherApplication,
  type TeacherLanguage,
  teacherApplicationError,
} from '@chessforall/shared'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { fetchApplication, sendApplication } from './api'

/** On the member's profile: apply to be a volunteer teacher, and see how it is going. */
export function TeacherApplicationCard() {
  const { t } = useTranslation()
  const [application, setApplication] = useState<TeacherApplication | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [bio, setBio] = useState('')
  const [languages, setLanguages] = useState<TeacherLanguage[]>(['pt'])
  const [problem, setProblem] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchApplication().then((value) => {
      if (cancelled) return
      setApplication(value)
      if (value) {
        setBio(value.bio)
        setLanguages(value.languages)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (application === undefined) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    const request = { bio, languages }
    const invalid = teacherApplicationError(request)
    setProblem(invalid)
    if (invalid) return
    setSending(true)
    const saved = await sendApplication(request)
    setSending(false)
    if (typeof saved === 'string') return setProblem(['needs_birth_year', 'adult_only'].includes(saved) ? saved : 'failed')
    setApplication(saved)
    setEditing(false)
  }

  const toggle = (language: TeacherLanguage) =>
    setLanguages((current) => (current.includes(language) ? current.filter((l) => l !== language) : [...current, language]))

  const showForm = editing || application === null

  return (
    <section aria-labelledby="teacher-title" className="mt-6 flex flex-col gap-3 rounded-lg border border-border p-4">
      <h2 id="teacher-title" className="font-bold">
        {t('teachers.cardTitle')}
      </h2>
      {application && !editing && (
        <>
          <p className="text-sm" role="status">
            {t(`teachers.status.${application.status}`)}
          </p>
          {application.note && <p className="text-sm text-text-muted">{t('teachers.note', { note: application.note })}</p>}
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            {application.status === 'rejected' ? t('teachers.applyAgain') : t('teachers.edit')}
          </Button>
        </>
      )}
      {application === null && !editing && <p className="text-sm text-text-muted">{t('teachers.pitch')}</p>}
      {showForm && (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="teacher-bio" className="text-sm font-semibold">
            {t('teachers.bioLabel')}
          </label>
          <textarea
            id="teacher-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            maxLength={TEACHER_BIO_MAX_LENGTH}
            placeholder={t('teachers.bioPlaceholder')}
            className="rounded-md border border-border bg-surface p-2 text-sm"
          />
          <span className="text-xs text-text-muted">
            {t('teachers.bioHint', { min: TEACHER_BIO_MIN_LENGTH, max: TEACHER_BIO_MAX_LENGTH, count: bio.trim().length })}
          </span>
          <fieldset className="flex flex-wrap gap-3 text-sm">
            <legend className="mb-1 font-semibold">{t('teachers.languagesLabel')}</legend>
            {TEACHER_LANGUAGES.map((language) => (
              <label key={language} className="flex items-center gap-1">
                <input type="checkbox" checked={languages.includes(language)} onChange={() => toggle(language)} />
                {t(`teachers.language.${language}`)}
              </label>
            ))}
          </fieldset>
          {problem && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t(`teachers.problem.${problem}`, { min: TEACHER_BIO_MIN_LENGTH, max: TEACHER_BIO_MAX_LENGTH })}
            </p>
          )}
          <p className="text-xs text-text-muted">{t('teachers.review')}</p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={sending}>
              {t('teachers.send')}
            </Button>
            {editing && (
              <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
                {t('teachers.cancel')}
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}
