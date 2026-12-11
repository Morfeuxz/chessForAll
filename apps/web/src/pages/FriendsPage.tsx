import { type FriendInfo, type FriendsResponse, SEEK_POOLS } from '@chessforall/shared'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'
import { addFriend, challengeFriend, removeFriend } from '../features/friends/api'
import { BlockedList } from '../features/moderation/BlockedList'

async function fetchFriends(): Promise<FriendsResponse | null> {
  const response = await fetch('/api/friends').catch(() => null)
  return response?.ok ? ((await response.json()) as FriendsResponse) : null
}

/** Friends of the signed-in member: requests, who is online, challenges. */
export function FriendsPage() {
  const { t } = useTranslation()
  const { user, loading } = useCurrentUser()
  const [data, setData] = useState<FriendsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [name, setName] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const apply = useCallback((next: FriendsResponse | null) => {
    if (next) setData(next)
    setFailed(next === null)
  }, [])
  const reload = useCallback(() => fetchFriends().then(apply), [apply])

  const memberId = user && !user.isGuest ? user.id : null
  useEffect(() => {
    document.title = `${t('friends.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])
  useEffect(() => {
    if (!memberId) return
    let cancelled = false
    void fetchFriends().then((next) => !cancelled && apply(next))
    // Online status changes: refresh now and then.
    const timer = setInterval(() => void fetchFriends().then((next) => !cancelled && apply(next)), 30_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [memberId, apply])

  if (loading) return null
  if (!user || user.isGuest) {
    return (
      <Container className="py-10 sm:py-16">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('friends.title')}</h1>
          <p className="mt-2 text-text-muted">{t('friends.needAccount')}</p>
          <Button to={user ? '/cadastro' : '/entrar'} className="mt-4">
            {t(user ? 'auth.signUp.title' : 'auth.signIn.title')}
          </Button>
        </Card>
      </Container>
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const username = name.trim().replace(/^@/, '')
    if (!username) return
    const status = await addFriend(username)
    setNotice(status ? t(status === 'friends' ? 'friends.nowFriends' : 'friends.requestSent', { name: username }) : t('friends.notFound'))
    if (status) setName('')
    void reload()
  }

  async function act(action: Promise<unknown>) {
    await action
    void reload()
  }

  return (
    <Container className="py-6 sm:py-10">
      <Card className="mx-auto flex max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-extrabold">{t('friends.title')}</h1>

        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2">
          <label htmlFor="friend-name" className="text-sm font-semibold">
            {t('friends.addLabel')}
          </label>
          <div className="flex gap-2">
            <input
              id="friend-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3"
            />
            <Button type="submit" disabled={!name.trim()}>
              {t('friends.add')}
            </Button>
          </div>
          {notice && (
            <p role="status" className="text-sm text-text-muted">
              {notice}
            </p>
          )}
        </form>

        {failed && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('friends.failed')}
          </p>
        )}

        {data && data.incoming.length > 0 && (
          <section aria-labelledby="incoming-title" className="flex flex-col gap-2">
            <h2 id="incoming-title" className="text-sm font-semibold text-text-muted">
              {t('friends.incoming')}
            </h2>
            <ul className="flex flex-col divide-y divide-border">
              {data.incoming.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                  <Link to={`/@/${r.username}`} className="font-semibold hover:underline">
                    {r.username}
                  </Link>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void act(addFriend(r.username))}>
                      {t('friends.acceptRequest')}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void act(removeFriend(r.username))}>
                      {t('friends.decline')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="friends-title" className="flex flex-col gap-2">
          <h2 id="friends-title" className="text-sm font-semibold text-text-muted">
            {t('friends.list', { count: data?.friends.length ?? 0 })}
          </h2>
          {data && data.friends.length === 0 && <p className="text-sm text-text-muted">{t('friends.empty')}</p>}
          <ul className="flex flex-col divide-y divide-border">
            {data?.friends.map((f) => (
              <FriendRow key={f.id} friend={f} onRemove={() => void act(removeFriend(f.username))} />
            ))}
          </ul>
        </section>

        {data && data.outgoing.length > 0 && (
          <section aria-labelledby="outgoing-title" className="flex flex-col gap-2">
            <h2 id="outgoing-title" className="text-sm font-semibold text-text-muted">
              {t('friends.outgoing')}
            </h2>
            <ul className="flex flex-col divide-y divide-border">
              {data.outgoing.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                  <Link to={`/@/${r.username}`} className="hover:underline">
                    {r.username}
                  </Link>
                  <Button size="sm" variant="ghost" onClick={() => void act(removeFriend(r.username))}>
                    {t('friends.cancelRequest')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <BlockedList />
      </Card>
    </Container>
  )
}

function FriendRow({ friend, onRemove }: { friend: FriendInfo; onRemove: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [choosing, setChoosing] = useState(false)
  const [pool, setPool] = useState('5+0')
  const [failed, setFailed] = useState(false)

  async function challenge() {
    const timeControl = SEEK_POOLS.find((p) => p.id === pool)!.timeControl
    const gameId = await challengeFriend(friend.username, { timeControl, color: 'random' })
    if (gameId) void navigate(`/jogar/${gameId}`)
    else setFailed(true)
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className={`size-2.5 rounded-full ${friend.online ? 'bg-green-600' : 'bg-surface-muted ring-1 ring-border'}`}
        />
        <Link to={`/@/${friend.username}`} className="font-semibold hover:underline">
          {friend.username}
        </Link>
        <span className="text-xs text-text-muted">{t(friend.online ? 'friends.online' : 'friends.offline')}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setChoosing((c) => !c)}>
            {t('friends.challenge')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.confirm(t('friends.removeConfirm', { name: friend.username })) && onRemove()}>
            {t('friends.remove')}
          </Button>
        </div>
      </div>
      {choosing && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-muted p-2 text-sm">
          <label htmlFor={`pool-${friend.id}`}>{t('online.timeControl')}</label>
          <select
            id={`pool-${friend.id}`}
            value={pool}
            onChange={(e) => setPool(e.target.value)}
            className="min-h-9 rounded-md border border-border bg-surface px-2"
          >
            {SEEK_POOLS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} · {t(`game.speed.${p.speed}`)}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => void challenge()}>
            {t('friends.sendChallenge')}
          </Button>
          {!friend.online && <span className="text-xs text-text-muted">{t('friends.offlineChallenge')}</span>}
          {failed && (
            <span role="alert" className="text-xs text-red-600 dark:text-red-400">
              {t('friends.challengeFailed')}
            </span>
          )}
        </div>
      )}
    </li>
  )
}
