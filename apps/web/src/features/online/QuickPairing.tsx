import { SEEK_POOLS } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui'
import { authClient } from '../auth/client'
import { useCurrentUser } from '../auth/session'
import { useSeek } from './useSeek'

/** Pick a time control and get paired with the next player who picks the same. */
export function QuickPairing() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const { status, start, cancel } = useSeek((gameId) => void navigate(`/jogar/${gameId}`))
  const [signInFailed, setSignInFailed] = useState(false)

  async function seek(pool: string) {
    setSignInFailed(false)
    if (!user) {
      const { error } = await authClient.signIn.anonymous()
      if (error) {
        setSignInFailed(true)
        return
      }
    }
    start(pool)
  }

  if (status.kind === 'seeking') {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg bg-surface-muted p-4 text-center text-sm" role="status">
        <span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
        <p className="font-semibold">{t('online.seeking', { pool: status.pool })}</p>
        <Elapsed since={status.since} />
        <Button variant="secondary" onClick={cancel}>
          {t('online.cancelSeek')}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-text-muted">{t('online.seekHint')}</p>
      <div className="grid grid-cols-3 gap-1">
        {SEEK_POOLS.map((pool) => (
          <button
            key={pool.id}
            type="button"
            onClick={() => void seek(pool.id)}
            className="flex min-h-14 flex-col items-center justify-center rounded-md border border-border hover:border-primary hover:bg-surface-muted"
          >
            <span className="text-base font-bold">{pool.id}</span>
            <span className="text-xs text-text-muted">{t(`game.speed.${pool.speed}`)}</span>
          </button>
        ))}
      </div>
      {!user && <p className="text-xs text-text-muted">{t('online.guestNote')}</p>}
      {(signInFailed || status.kind === 'failed') && (
        <p role="alert" className="text-red-600 dark:text-red-400">
          {t('online.seekFailed')}
        </p>
      )}
    </div>
  )
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return <span className="font-mono tabular-nums text-text-muted">{text}</span>
}
