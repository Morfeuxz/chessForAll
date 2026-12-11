import { CLASS_TITLE_MAX_LENGTH, type ClassInfo, type ClassVisibility, type TeacherApplication } from '@chessforall/shared'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'
import { createClass, fetchClasses } from '../features/classes/api'
import { fetchApplication } from '../features/teachers/api'

/** /aulas: live classes, and the form for teachers to open one. */
export function ClassesPage() {
  const { t } = useTranslation()
  const { user } = useCurrentUser()
  const [classes, setClasses] = useState<ClassInfo[] | null | undefined>(undefined)
  const [application, setApplication] = useState<TeacherApplication | null | undefined>(undefined)
  const userId = user && !user.isGuest ? user.id : null

  useEffect(() => {
    document.title = `${t('classes.title')} · chessForAll`
    let cancelled = false
    void fetchClasses().then((list) => !cancelled && setClasses(list))
    return () => {
      cancelled = true
      document.title = 'chessForAll'
    }
  }, [t, userId])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void fetchApplication().then((a) => !cancelled && setApplication(a))
    return () => {
      cancelled = true
    }
  }, [userId])

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div>
        <h1 className="text-3xl font-extrabold">{t('classes.title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('classes.intro')}</p>
      </div>
      {application?.status === 'approved' && <CreateClassForm />}
      {classes === undefined && <p className="text-text-muted">{t('online.loading')}</p>}
      {classes === null && <p className="text-text-muted">{t('classes.unavailable')}</p>}
      {classes?.length === 0 && <p className="text-text-muted">{t('classes.none')}</p>}
      {classes && classes.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {classes.map((c) => (
            <li key={c.id}>
              <Link to={`/aulas/${c.id}`} className="block rounded-xl">
                <Card className="flex flex-col gap-1 hover:border-primary">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold">{c.title}</h2>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs">{t(`classes.visibility.${c.visibility}`)}</span>
                  </div>
                  <p className="text-sm text-text-muted">{t('classes.by', { teacher: c.teacher, count: c.present })}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-text-muted">
        {t('classes.rules')} <Link to="/professores" className="underline">{t('classes.teachersLink')}</Link>
      </p>
    </Container>
  )
}

function CreateClassForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [visibility, setVisibility] = useState<ClassVisibility>('open')
  const [invited, setInvited] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const names = invited.split(/[\s,]+/).map((n) => n.replace(/^@/, '')).filter(Boolean)
    const result = await createClass({ title, visibility, ...(visibility === 'closed' ? { invited: names } : {}) })
    if ('error' in result) return setProblem(result.error)
    void navigate(`/aulas/${result.id}`)
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="font-bold">{t('classes.create')}</h2>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={CLASS_TITLE_MAX_LENGTH}
          aria-label={t('classes.titleLabel')}
          placeholder={t('classes.titlePlaceholder')}
          className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm"
        />
        <fieldset className="flex flex-col gap-1 text-sm">
          {(['open', 'closed'] as const).map((v) => (
            <label key={v} className="flex items-start gap-2">
              <input type="radio" name="visibility" checked={visibility === v} onChange={() => setVisibility(v)} className="mt-1" />
              <span>
                <strong>{t(`classes.visibility.${v}`)}</strong>: {t(`classes.visibilityHelp.${v}`)}
              </span>
            </label>
          ))}
        </fieldset>
        {visibility === 'closed' && (
          <input
            value={invited}
            onChange={(e) => setInvited(e.target.value)}
            aria-label={t('classes.invitedLabel')}
            placeholder={t('classes.invitedPlaceholder')}
            className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm"
          />
        )}
        {problem && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t(`classes.problem.${['bad_request', 'not_found', 'forbidden'].includes(problem) ? problem : 'failed'}`)}
          </p>
        )}
        <Button type="submit" size="sm">
          {t('classes.start')}
        </Button>
      </form>
    </Card>
  )
}
