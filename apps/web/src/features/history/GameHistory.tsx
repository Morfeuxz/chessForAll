import type { GameSummary, GamesResponse } from '@chessforall/shared'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '../../components/ui'

type Outcome = 'won' | 'lost' | 'draw'

function outcomeFor(game: GameSummary, userId: string): Outcome {
  if (game.winner === null) return 'draw'
  const mine = game.white?.id === userId ? 'white' : 'black'
  return game.winner === mine ? 'won' : 'lost'
}

async function fetchPage(url: string, before: string | null): Promise<GamesResponse> {
  const query = before ? `?before=${encodeURIComponent(before)}` : ''
  const response = await fetch(`${url}${query}`)
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as GamesResponse
}

const OUTCOME_STYLE: Record<Outcome, string> = {
  won: 'bg-green-600 text-white',
  lost: 'bg-red-600 text-white',
  draw: 'bg-surface-muted text-text',
}

type Props = {
  /** API that answers GamesResponse pages, e.g. /api/me/games. */
  url: string
  /** Whose point of view: results and rating changes are shown for this player. */
  userId: string
  /** Shown when there are no games. */
  empty: ReactNode
}

/** Finished games of a player, newest first, with links to view, analyse and download. */
export function GameHistory({ url, userId, empty }: Props) {
  const { t, i18n } = useTranslation()
  const [games, setGames] = useState<GameSummary[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  const apply = useCallback((page: GamesResponse, append: boolean) => {
    setGames((current) => (append ? [...current, ...page.games] : page.games))
    setNext(page.next)
    setState('ready')
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchPage(url, null).then(
      (page) => !cancelled && apply(page, false),
      () => !cancelled && setState('failed'),
    )
    return () => {
      cancelled = true
    }
  }, [url, apply])

  function loadMore(before: string) {
    setState('loading')
    fetchPage(url, before).then(
      (page) => apply(page, true),
      () => setState('failed'),
    )
  }

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="flex flex-col gap-4">
      {state === 'ready' && games.length === 0 && empty}
    <ul className="flex flex-col divide-y divide-border">
      {games.map((game) => {
        const outcome = outcomeFor(game, userId)
        const mine = game.white?.id === userId ? 'white' : 'black'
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
                {t('games.versus')}{' '}
                {opponent && !opponent.isGuest ? (
                  <Link to={`/@/${opponent.username}`} className="hover:underline">
                    {opponent.username}
                  </Link>
                ) : (
                  (opponent?.username ?? '?')
                )}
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
    </div>
  )
}
