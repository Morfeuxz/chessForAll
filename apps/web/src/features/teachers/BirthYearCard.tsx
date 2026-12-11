import { type AgeResponse, isValidBirthYear } from '@chessforall/shared'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { fetchAge, sendBirthYear } from './api'

const THIS_YEAR = new Date().getFullYear()

/** On the member's profile: the birth year, asked once, for live classes and teaching. */
export function BirthYearCard() {
  const { t } = useTranslation()
  const [age, setAge] = useState<AgeResponse | null | undefined>(undefined)
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchAge().then((a) => !cancelled && setAge(a))
    return () => {
      cancelled = true
    }
  }, [])

  if (!age) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    const year = Number(value)
    if (!isValidBirthYear(year)) return setProblem('bad_request')
    const saved = await sendBirthYear(year)
    if (typeof saved === 'string') return setProblem(saved)
    setProblem(null)
    setAge(saved)
  }

  return (
    <section aria-labelledby="age-title" className="mt-6 flex flex-col gap-2 rounded-lg border border-border p-4">
      <h2 id="age-title" className="font-bold">
        {t('age.title')}
      </h2>
      {age.birthYear !== null ? (
        <p className="text-sm" role="status">
          {t('age.saved', { year: age.birthYear })} {t(`age.group.${age.ageGroup}`)}
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <p className="text-sm text-text-muted">{t('age.why')}</p>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1900}
              max={THIS_YEAR}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-label={t('age.label')}
              placeholder={t('age.placeholder')}
              className="min-h-10 w-32 rounded-md border border-border bg-surface px-3 text-sm"
            />
            <Button type="submit" size="sm">
              {t('age.save')}
            </Button>
          </div>
          <p className="text-xs text-text-muted">{t('age.once')}</p>
          {problem && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t(`age.problem.${problem === 'already_set' || problem === 'bad_request' ? problem : 'failed'}`)}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
