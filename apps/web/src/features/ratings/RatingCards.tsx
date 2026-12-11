import { type PuzzleRatingInfo, type RatingInfo, type RatingsResponse, SPEEDS } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** The signed-in user's rating in each speed (1500? before the first rated game). */
export function RatingCards() {
  const { t } = useTranslation()
  const [data, setData] = useState<RatingsResponse | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/me/ratings')
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json() as Promise<RatingsResponse>
      })
      .then(
        (body) => !cancelled && setData(body),
        () => !cancelled && setFailed(true),
      )
    return () => {
      cancelled = true
    }
  }, [])

  if (failed) return <p className="text-sm text-text-muted">{t('ratings.failed')}</p>
  if (!data) return null
  return <RatingGrid ratings={data.ratings} puzzle={data.puzzle} />
}

/** One card per speed and one for puzzles; "1500?" where nothing was played yet. */
export function RatingGrid({ ratings, puzzle }: { ratings: RatingInfo[]; puzzle: PuzzleRatingInfo | null }) {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="ratings-title">
      <h2 id="ratings-title" className="mb-2 text-sm font-semibold text-text-muted">
        {t('ratings.title')}
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {SPEEDS.map((speed) => {
          const info = ratings.find((r) => r.speed === speed)
          return (
            <li key={speed} className="rounded-lg bg-surface-muted p-3">
              <p className="text-xs font-semibold text-text-muted">{t(`game.speed.${speed}`)}</p>
              <p className="text-2xl font-extrabold tabular-nums">
                {info ? info.rating : 1500}
                {(!info || info.provisional) && (
                  <span title={t('ratings.provisional')} className="text-text-muted">
                    ?
                  </span>
                )}
              </p>
              <p className="text-xs text-text-muted">{t('ratings.games', { count: info?.games ?? 0 })}</p>
            </li>
          )
        })}
        <li className="rounded-lg bg-surface-muted p-3">
          <p className="text-xs font-semibold text-text-muted">{t('puzzles.ratingCard')}</p>
          <p className="text-2xl font-extrabold tabular-nums">
            {puzzle ? puzzle.rating : 1500}
            {(!puzzle || puzzle.provisional) && (
              <span title={t('ratings.provisional')} className="text-text-muted">
                ?
              </span>
            )}
          </p>
          <p className="text-xs text-text-muted">{t('puzzles.attempts', { count: puzzle?.attempts ?? 0 })}</p>
        </li>
      </ul>
    </section>
  )
}
