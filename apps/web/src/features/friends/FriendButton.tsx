import type { FriendshipStatus } from '@chessforall/shared'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { addFriend, removeFriend } from './api'

/** Friendship action on a public profile. */
export function FriendButton({ username, initial }: { username: string; initial: FriendshipStatus }) {
  const { t } = useTranslation()
  const [status, setStatus] = useState(initial)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<FriendshipStatus | null>) {
    setBusy(true)
    const next = await action()
    setBusy(false)
    if (next) setStatus(next)
  }
  const add = () => run(() => addFriend(username))
  const remove = () => run(async () => ((await removeFriend(username)) ? 'none' : null))

  if (status === 'friends') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-semibold">{t('friends.areFriends')}</span>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove()}>
          {t('friends.remove')}
        </Button>
      </div>
    )
  }
  if (status === 'outgoing') {
    return (
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void remove()}>
        {t('friends.cancelRequest')}
      </Button>
    )
  }
  if (status === 'incoming') {
    return (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => void add()}>
          {t('friends.acceptRequest')}
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void remove()}>
          {t('friends.decline')}
        </Button>
      </div>
    )
  }
  return (
    <Button size="sm" disabled={busy} onClick={() => void add()}>
      {t('friends.add')}
    </Button>
  )
}
