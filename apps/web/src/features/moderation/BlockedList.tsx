import type { BlockedUser, BlocksResponse } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '../../components/ui'
import { setBlocked } from './api'

/** Members the signed-in member blocked, with a way to unblock. */
export function BlockedList() {
  const { t } = useTranslation()
  const [blocked, setList] = useState<BlockedUser[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/blocks')
      .then((response) => (response.ok ? (response.json() as Promise<BlocksResponse>) : null))
      .then(
        (data) => !cancelled && data && setList(data.blocked),
        () => {},
      )
    return () => {
      cancelled = true
    }
  }, [])

  if (!blocked) return null
  return (
    <section aria-labelledby="blocked-title" className="flex flex-col gap-2">
      <h2 id="blocked-title" className="text-sm font-semibold text-text-muted">
        {t('block.title')}
      </h2>
      {blocked.length === 0 && <p className="text-sm text-text-muted">{t('block.empty')}</p>}
      <ul className="flex flex-col divide-y divide-border">
        {blocked.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-2 py-2">
            <Link to={`/@/${b.username}`} className="hover:underline">
              {b.username}
            </Link>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void setBlocked(b.username, false).then((ok) => ok && setList((list) => list?.filter((x) => x.id !== b.id) ?? null))
              }
            >
              {t('block.unblock')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
