import type { PublicProfileResponse } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { FriendButton } from '../features/friends/FriendButton'
import { BlockButton } from '../features/moderation/BlockButton'
import { TeacherBadge } from '../features/teachers/TeacherBadge'
import { ReportDialog } from '../features/moderation/ReportDialog'
import { GameHistory } from '../features/history/GameHistory'
import { RatingGrid } from '../features/ratings/RatingCards'

/** Public profile of a member at /@/:username: ratings, results and games. */
export function PublicProfilePage() {
  const { t, i18n } = useTranslation()
  const { username = '' } = useParams()
  const [loaded, setLoaded] = useState<{ username: string; profile: PublicProfileResponse | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/users/${encodeURIComponent(username)}`)
      .then((response) => (response.ok ? (response.json() as Promise<PublicProfileResponse>) : null))
      .then(
        (profile) => !cancelled && setLoaded({ username, profile }),
        () => !cancelled && setLoaded({ username, profile: null }),
      )
    return () => {
      cancelled = true
    }
  }, [username])

  const profile = loaded?.username === username ? loaded.profile : undefined
  const name = profile?.user.username ?? username
  useEffect(() => {
    document.title = `${name} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [name])

  if (profile === undefined) return <Container className="py-10 text-center text-text-muted">{t('online.loading')}</Container>
  if (profile === null) {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('publicProfile.notFound')}</h1>
          <Button to="/" variant="secondary" className="mt-6">
            {t('pages.backHome')}
          </Button>
        </Card>
      </Container>
    )
  }

  const { stats } = profile
  const since = new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(new Date(profile.user.createdAt))

  return (
    <Container className="py-6 sm:py-10">
      <Card className="mx-auto flex max-w-3xl flex-col gap-6">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-contrast"
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold">{name}</h1>
            <p className="text-sm text-text-muted">{t('publicProfile.since', { date: since })}</p>
          </div>
          {profile.friendship && <MemberActions profile={profile} />}
        </div>

        {profile.teacher && <TeacherBadge username={name} teacher={profile.teacher} />}

        <RatingGrid ratings={profile.ratings} puzzle={profile.puzzle} />

        <p className="text-sm">
          {t('publicProfile.stats', { count: stats.games })}{' '}
          <span className="text-green-700 dark:text-green-400">{t('publicProfile.wins', { count: stats.wins })}</span> ·{' '}
          <span className="text-red-600 dark:text-red-400">{t('publicProfile.losses', { count: stats.losses })}</span> ·{' '}
          {t('publicProfile.draws', { count: stats.draws })}
        </p>

        <section aria-labelledby="games-title" className="flex flex-col gap-2">
          <h2 id="games-title" className="text-sm font-semibold text-text-muted">
            {t('publicProfile.games')}
          </h2>
          <GameHistory
            url={`/api/users/${encodeURIComponent(profile.user.username)}/games`}
            userId={profile.user.id}
            empty={<p className="text-sm text-text-muted">{t('publicProfile.noGames')}</p>}
          />
        </section>
      </Card>
    </Container>
  )
}

/** Friendship, block and report, for a signed-in member looking at someone else. */
function MemberActions({ profile }: { profile: PublicProfileResponse }) {
  const { t } = useTranslation()
  const [blocked, setBlocked] = useState(profile.blocked)
  // Blocking ends the friendship; after that it starts again from nothing.
  const [blockChanges, setBlockChanges] = useState(0)
  const [reporting, setReporting] = useState(false)
  const { username } = profile.user

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
      {blocked ? (
        <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-semibold">{t('block.blocked')}</span>
      ) : (
        <FriendButton key={blockChanges} username={username} initial={blockChanges ? 'none' : (profile.friendship ?? 'none')} />
      )}
      <div className="flex gap-1">
        <BlockButton
          username={username}
          initial={profile.blocked}
          onChange={(next) => {
            setBlocked(next)
            setBlockChanges((n) => n + 1)
          }}
        />
        <Button size="sm" variant="ghost" onClick={() => setReporting(true)}>
          {t('report.open')}
        </Button>
      </div>
      {reporting && <ReportDialog username={username} onClose={() => setReporting(false)} />}
    </div>
  )
}
