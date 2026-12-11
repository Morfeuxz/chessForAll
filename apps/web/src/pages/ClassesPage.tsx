import {
  CLASS_MAX_DAYS_AHEAD,
  CLASS_TITLE_MAX_LENGTH,
  type ClassInfo,
  type ClassVisibility,
  type TeacherApplication,
} from '@chessforall/shared'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'
import { createClass, fetchClasses, signUpForClass, startClass } from '../features/classes/api'
import { fetchApplication } from '../features/teachers/api'

const DURATIONS = [30, 45, 60, 90, 120] as const
const CREATE_PROBLEMS = ['bad_request', 'not_found', 'forbidden']

/** /aulas: live classes, the coming ones, and the form for teachers to open or schedule one. */
export function ClassesPage() {
  const { t } = useTranslation()
  const { user } = useCurrentUser()
  const [classes, setClasses] = useState<ClassInfo[] | null | undefined>(undefined)
  const [application, setApplication] = useState<TeacherApplication | null | undefined>(undefined)
  const userId = user && !user.isGuest ? user.id : null
  const username = user && !user.isGuest ? user.username : null

  const reload = useCallback(() => fetchClasses().then(setClasses), [])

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

  const live = classes?.filter((c) => c.status === 'live') ?? []
  const scheduled = (classes?.filter((c) => c.status === 'scheduled') ?? []).sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''))

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div>
        <h1 className="text-3xl font-extrabold">{t('classes.title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('classes.intro')}</p>
      </div>
      {application?.status === 'approved' && <CreateClassForm onScheduled={() => void reload()} />}
      {classes === undefined && <p className="text-text-muted">{t('online.loading')}</p>}
      {classes === null && <p className="text-text-muted">{t('classes.unavailable')}</p>}
      {classes && (
        <section aria-labelledby="live-classes" className="flex flex-col gap-3">
          <h2 id="live-classes" className="text-xl font-bold">
            {t('classes.liveNow')}
          </h2>
          {live.length === 0 && <p className="text-text-muted">{t('classes.none')}</p>}
          {live.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {live.map((c) => (
                <li key={c.id}>
                  <Link to={`/aulas/${c.id}`} className="block rounded-xl">
                    <Card className="flex flex-col gap-1 hover:border-primary">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold">{c.title}</h3>
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs">{t(`classes.visibility.${c.visibility}`)}</span>
                      </div>
                      <p className="text-sm text-text-muted">{t('classes.by', { teacher: c.teacher, count: c.present })}</p>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {classes && (
        <section aria-labelledby="coming-classes" className="flex flex-col gap-3">
          <h2 id="coming-classes" className="text-xl font-bold">
            {t('classes.coming')}
          </h2>
          {scheduled.length === 0 && <p className="text-text-muted">{t('classes.noneComing')}</p>}
          {scheduled.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {scheduled.map((c) => (
                <li key={c.id}>
                  <ScheduledCard info={c} username={username} onChange={() => void reload()} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="text-sm text-text-muted">
        {t('classes.rules')} <Link to="/professores" className="underline">{t('classes.teachersLink')}</Link>
      </p>
    </Container>
  )
}

function ScheduledCard({ info, username, onChange }: { info: ClassInfo; username: string | null; onChange: () => void }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const mine = username !== null && username.toLowerCase() === info.teacher.toLowerCase()
  const when = info.startsAt
    ? new Date(info.startsAt).toLocaleString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : ''

  async function run(work: () => Promise<string | null>, after: () => void) {
    setBusy(true)
    const error = await work()
    setBusy(false)
    setProblem(error)
    if (!error) after()
  }

  return (
    <Card className="flex h-full flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold">{info.title}</h3>
        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs">{t(`classes.visibility.${info.visibility}`)}</span>
      </div>
      <p className="text-sm">
        <time dateTime={info.startsAt ?? undefined}>{when}</time>
        {info.durationMinutes && <span className="text-text-muted"> · {t('classes.minutes', { count: info.durationMinutes })}</span>}
      </p>
      <p className="text-sm text-text-muted">{t('classes.scheduledBy', { teacher: info.teacher, count: info.signups })}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {mine && (
          <Button size="sm" disabled={busy} onClick={() => void run(() => startClass(info.id), () => void navigate(`/aulas/${info.id}`))}>
            {t('classes.startNow')}
          </Button>
        )}
        {!mine && username && (
          <Button
            size="sm"
            variant={info.signedUp ? 'secondary' : 'primary'}
            disabled={busy}
            onClick={() => void run(() => signUpForClass(info.id, !info.signedUp), onChange)}
          >
            {info.signedUp ? t('classes.cancelSignup') : t('classes.signUp')}
          </Button>
        )}
        {!mine && !username && (
          <Button size="sm" variant="secondary" to="/entrar">
            {t('classes.signInToSignUp')}
          </Button>
        )}
        {info.signedUp && <span className="text-xs text-primary">✓ {t('classes.signedUp')}</span>}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t(`classes.refused.${problem}`, { defaultValue: t('classes.refused.other') })}
          {problem === 'needs_birth_year' && (
            <>
              {' '}
              <Link to="/perfil" className="underline">
                {t('classes.goProfile')}
              </Link>
            </>
          )}
        </p>
      )}
    </Card>
  )
}

/** The value for a datetime-local input, in the browser's time zone. */
function localInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function CreateClassForm({ onScheduled }: { onScheduled: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [visibility, setVisibility] = useState<ClassVisibility>('open')
  const [invited, setInvited] = useState('')
  const [when, setWhen] = useState<'now' | 'later'>('now')
  const [startsAt, setStartsAt] = useState('')
  const [duration, setDuration] = useState<number>(60)
  const [problem, setProblem] = useState<string | null>(null)
  const [scheduled, setScheduled] = useState(false)
  const [limits] = useState(() => {
    const now = Date.now()
    return { min: localInputValue(new Date(now + 5 * 60_000)), max: localInputValue(new Date(now + CLASS_MAX_DAYS_AHEAD * 86_400_000)) }
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setScheduled(false)
    const names = invited.split(/[\s,]+/).map((n) => n.replace(/^@/, '')).filter(Boolean)
    const later = when === 'later'
    if (later && !startsAt) return setProblem('bad_request')
    const result = await createClass({
      title,
      visibility,
      ...(visibility === 'closed' ? { invited: names } : {}),
      ...(later ? { startsAt: new Date(startsAt).toISOString(), durationMinutes: duration } : {}),
    })
    if ('error' in result) return setProblem(result.error)
    setProblem(null)
    if (!later) return void navigate(`/aulas/${result.id}`)
    setTitle('')
    setInvited('')
    setStartsAt('')
    setScheduled(true)
    onScheduled()
  }

  const inputClass = 'min-h-10 rounded-md border border-border bg-surface px-3 text-sm'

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
          className={inputClass}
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
            className={inputClass}
          />
        )}
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">{t('classes.whenLabel')}</legend>
          {(['now', 'later'] as const).map((w) => (
            <label key={w} className="flex items-center gap-2">
              <input type="radio" name="when" checked={when === w} onChange={() => setWhen(w)} />
              {t(`classes.when.${w}`)}
            </label>
          ))}
        </fieldset>
        {when === 'later' && (
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="flex flex-col gap-1">
              {t('classes.startsAtLabel')}
              <input type="datetime-local" value={startsAt} min={limits.min} max={limits.max} onChange={(e) => setStartsAt(e.target.value)} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1">
              {t('classes.durationLabel')}
              <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputClass}>
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {t('classes.minutes', { count: d })}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {problem && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t(`classes.problem.${CREATE_PROBLEMS.includes(problem) ? problem : 'failed'}`)}
          </p>
        )}
        {scheduled && <p className="text-sm text-primary">{t('classes.scheduled')}</p>}
        <Button type="submit" size="sm">
          {when === 'now' ? t('classes.start') : t('classes.schedule')}
        </Button>
      </form>
    </Card>
  )
}
