import type { GameSummary, GamesResponse } from '@chessforall/shared'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'

type Outcome = 'won' | 'lost' | 'draw'

function outcomeFor(game: GameSummary, userId: string): Outcome {
  if (game.winner === null) return 'draw'
  const mine = game.white?.id === userId ? 'white' : 'black'
  return game.winner === mine ? 'won' : 'lost'
}

async function fetchPage(before: string | null): Promise<GamesResponse> {
  const query = before ? `?before=${encodeURIComponent(before)}` : ''
  const response = await fetch(`/api/me/games${query}`)
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as GamesResponse
}

const OUTCOME_STYLE: Record<Outcome, string> = {
  won: 'bg-green-600 text-white',
  lost: 'bg-red-600 text-white',
  draw: 'bg-surface-muted text-text',
}

/** The signed-in user's finished games, newest first, with links to view, analyse and download. */
export function GamesPage() {
  const { t, i18n } = useTranslation()
  const { user, loading } = useCurrentUser()
  const [games, setGames] = useState<GameSummary[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  const apply = useCallback((page: GamesResponse, append: boolean) => {
    setGames((current) => (append ? [...current, ...page.games] : page.games))
    setNext(page.next)
    setState('ready')
  }, [])

  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetchPage(null).then(
      (page) => !cancelled && apply(page, false),
      () => !cancelled && setState('failed'),
    )
    return () => {
      cancelled = true
    }
  }, [userId, apply])

  function loadMore(before: string) {
    setState('loading')
    fetchPage(before).then(
      (page) => apply(page, true),
      () => setState('failed'),
    )
  }

  if (loading) return null
  if (!user) {
    return (
      <Container className="py-10 sm:py-16">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('games.title')}</h1>
          <p className="mt-2 text-text-muted">{t('games.signIn')}</p>
          <Button to="/entrar" className="mt-4">
            {t('auth.signIn.title')}
          </Button>
        </Card>
      </Container>
    )
  }

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <Container className="py-6 sm:py-10">
      <Card className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold">{t('games.title')}</h1>
          <Button to="/analisar" variant="secondary" size="sm">
            {t('analysis.pgnImport')}
          </Button>
        </div>

        {state === 'ready' && games.length === 0 && (
          <div className="rounded-lg bg-surface-muted p-4 text-sm">
            <p>{t('games.empty')}</p>
            <Button to="/jogar" size="sm" className="mt-3">
              {t('analysis.playFirst')}
            </Button>
          </div>
        )}

        <ul className="flex flex-col divide-y divide-border">
          {games.map((game) => {
            const outcome = outcomeFor(game, user.id)
            const mine = game.white?.id === user.id ? 'white' : 'black'
            const opponent = mine === 'white' ? game.black : game.white
            const diff = game.ratingDiff?.[mine]
            return (
              <li key={game.id} className="flex flex-wrap items-center gap-3 py-3">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-bold ${OUTCOME_STYLE[outcome]}`}
                  title={t(`games.outcome.${outcome}`)}
                >
                  {t(`games.short.${outcome}`)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {t('games.vs', { name: opponent?.username ?? '?' })}
                    {opponent?.rating !== undefined && <span className="font-normal text-text-muted"> ({opponent.rating})</span>}
                    {diff !== undefined && (
                      <span className={`ml-2 text-sm ${diff >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-text-muted">
                    {t(`game.speed.${game.speed}`)} {game.timeControl.initialSeconds / 60}+{game.timeControl.incrementSeconds} ·{' '}
                    {t(game.rated ? 'online.rated' : 'online.casual')} · {t(`games.reason.${game.status}`)} ·{' '}
                    {t('games.moves', { count: Math.ceil(game.plies / 2) })} · {date.format(new Date(game.endedAt ?? game.createdAt))}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button to={`/jogar/${game.id}`} variant="ghost" size="sm">
                    {t('games.view')}
                  </Button>
                  <Button to={`/analisar/${game.id}`} variant="secondary" size="sm">
                    {t('games.analyze')}
                  </Button>
                  <Button href={`/api/games/${game.id}/pgn`} download variant="ghost" size="sm">
                    PGN
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>

        {state === 'failed' && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('games.failed')}
          </p>
        )}
        {state === 'loading' && <p className="text-sm text-text-muted">{t('online.loading')}</p>}
        {next && state === 'ready' && (
          <Button variant="secondary" onClick={() => loadMore(next)}>
            {t('games.more')}
          </Button>
        )}
      </Card>
    </Container>
  )
}
