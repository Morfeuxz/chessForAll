import { REPORT_DETAILS_MAX_LENGTH, REPORT_REASONS, type ReportReason, type ReportRequest } from '@chessforall/shared'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'

type Props = {
  username: string
  gameId?: string
  /** The class it is about (in a class room). */
  classId?: string
  onClose: () => void
}

/** Form to report a player to the moderators, in a modal dialog. */
export function ReportDialog({ username, gameId, classId, onClose }: Props) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<ReportReason>(gameId ? 'cheating' : 'abuse')
  const [details, setDetails] = useState('')
  const [state, setState] = useState<'editing' | 'sending' | 'sent' | 'failed' | 'tooMany'>('editing')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setState('sending')
    const body: ReportRequest = { username, reason, details, ...(gameId ? { gameId } : {}), ...(classId ? { classId } : {}) }
    const response = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    setState(response?.ok ? 'sent' : response?.status === 429 ? 'tooMany' : 'failed')
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="report-title"
      className="m-auto w-full max-w-md rounded-xl border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-black/50"
    >
      <h2 id="report-title" className="text-lg font-extrabold">
        {t('report.title', { name: username })}
      </h2>
      {state === 'sent' ? (
        <>
          <p role="status" className="mt-3 text-sm">
            {t('report.sent')}
          </p>
          <Button className="mt-4 w-full" onClick={() => dialog.current?.close()}>
            {t('report.close')}
          </Button>
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="mt-3 flex flex-col gap-3">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-semibold">{t('report.reason')}</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                {t(`report.reasons.${r}`)}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">{t('report.details')}</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={REPORT_DETAILS_MAX_LENGTH}
              rows={3}
              className="rounded-md border border-border bg-surface p-2"
            />
          </label>
          {(state === 'failed' || state === 'tooMany') && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t(state === 'tooMany' ? 'report.tooMany' : 'report.failed')}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              {t('report.cancel')}
            </Button>
            <Button type="submit" disabled={state === 'sending'}>
              {t('report.send')}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  )
}
