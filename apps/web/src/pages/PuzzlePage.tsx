import type { ErrorResponse, PuzzleAttemptResponse, PuzzleRatingInfo, PuzzleResponse } from '@chessforall/shared'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { usePuzzle } from '../features/puzzles/usePuzzle'

type Loaded =
  | { kind: 'ok'; data: PuzzleResponse }
  | { kind: 'empty' | 'unavailable' | 'notFound' }

async function fetchPuzzle(id: string | undefined): Promise<Loaded> {
  try {
    const response = await fetch(id ? `/api/puzzles/${encodeURIComponent(id)}` : '/api/puzzles/next')
    if (response.ok) return { kind: 'ok', data: (await response.json()) as PuzzleResponse }
    const body = (await response.json().catch(() => null)) as ErrorResponse | null
    if (body?.error?.code === 'no_puzzles') return { kind: 'empty' }
    if (body?.error?.code === 'not_found') return { kind: 'notFound' }
    return { kind: 'unavailable' }
  } catch {
    return { kind: 'unavailable' }
  }
}

/**
 * /puzzles draws the next puzzle and moves to /puzzles/:id (so the address can
 * be shared); /puzzles/:id shows that puzzle.
 */
export function PuzzlePage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const fromState = (location.state as { puzzle?: PuzzleResponse } | null)?.puzzle
  const [loaded, setLoaded] = useState<{ id: string | undefined; key: string; value: Loaded } | null>(null)

  useEffect(() => {
    document.title = `${t('pages.puzzles.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  useEffect(() => {
    if (id && fromState?.puzzle.id === id) return
    let cancelled = false
    void fetchPuzzle(id).then((value) => {
      if (cancelled) return
      if (!id && value.kind === 'ok') {
        void navigate(`/puzzles/${value.data.puzzle.id}`, { replace: true, state: { puzzle: value.data } })
        return
      }
      setLoaded({ id, key: location.key, value })
    })
    return () => {
      cancelled = true
    }
  }, [id, fromState, navigate, location.key])

  const value: Loaded | undefined =
    id && fromState?.puzzle.id === id
      ? { kind: 'ok', data: fromState }
      : loaded?.id === id && loaded?.key === location.key
        ? loaded.value
        : undefined

  if (!value) return <Container className="py-10 text-center text-text-muted">{t('online.loading')}</Container>
  if (value.kind !== 'ok') {
    return (
      <Container className="py-12">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('pages.puzzles.title')}</h1>
          <p className="mt-3 text-text-muted">{t(`puzzles.${value.kind}`)}</p>
          {value.kind === 'notFound' && (
            <Button to="/puzzles" className="mt-6">
              {t('puzzles.next')}
            </Button>
          )}
        </Card>
      </Container>
    )
  }
  return <PuzzleBoard key={`${value.data.puzzle.id}:${location.key}`} data={value.data} />
}

function PuzzleBoard({ data }: { data: PuzzleResponse }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { puzzle } = data
  const [rating, setRating] = useState<PuzzleRatingInfo | null>(data.rating)

  const send = useCallback(
    async (moves: string[]): Promise<PuzzleAttemptResponse | null> => {
      try {
        const response = await fetch(`/api/puzzles/${encodeURIComponent(puzzle.id)}/attempt`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ moves }),
        })
        if (!response.ok) return null
        const result = (await response.json()) as PuzzleAttemptResponse
        if (result.rating) setRating(result.rating)
        return result
      } catch {
        return null
      }
    },
    [puzzle.id],
  )

  const game = usePuzzle(puzzle, send)
  const over = game.status !== 'playing'
  const diff = game.result?.ratingDiff ?? null

  let message: string
  if (game.status === 'solved') message = game.failed ? t('puzzles.solvedWithHelp') : t('puzzles.solved')
  else if (game.status === 'shown') message = t('puzzles.shown')
  else if (game.mistake) message = t('puzzles.wrong')
  else if (!game.ready) message = t('puzzles.waiting')
  else if (game.failed) message = t('puzzles.tryAgain')
  else message = t(game.solver === 'white' ? 'puzzles.findWhite' : 'puzzles.findBlack')

  return (
    <Container className="py-6 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto w-full max-w-[min(100%,78vh)]">
          <ChessBoard
            game={game.board}
            orientation={game.solver}
            playerSide={game.solver}
            disabled={!game.ready || over}
            highlights={game.hint ? [game.hint] : []}
          />
        </div>

        <Card className="flex flex-col gap-4">
          <div>
            <h1 className="text-xl font-extrabold">{t('pages.puzzles.title')}</h1>
            {rating && (
              <p className="text-sm text-text-muted">
                {t('puzzles.yourRating')}{' '}
                <strong className="tabular-nums text-text">
                  {rating.rating}
                  {rating.provisional && '?'}
                </strong>
                {diff !== null && diff !== 0 && (
                  <span className={`ml-1 font-semibold ${diff > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {diff > 0 ? `+${diff}` : diff}
                  </span>
                )}
              </p>
            )}
          </div>

          <p
            role="status"
            className={`rounded-lg p-3 font-semibold ${
              game.status === 'solved' && !game.failed
                ? 'bg-green-600/15 text-green-700 dark:text-green-400'
                : game.mistake
                  ? 'bg-red-600/15 text-red-700 dark:text-red-400'
                  : 'bg-surface-muted'
            }`}
          >
            {message}
          </p>

          {over && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-text-muted">{t('puzzles.puzzleRating')}</dt>
              <dd className="tabular-nums">{puzzle.rating}</dd>
              {puzzle.themes.length > 0 && (
                <>
                  <dt className="text-text-muted">{t('puzzles.themes')}</dt>
                  <dd>{puzzle.themes.join(', ')}</dd>
                </>
              )}
            </dl>
          )}

          <div className="flex flex-wrap gap-2">
            {over ? (
              <Button onClick={() => void navigate('/puzzles')}>{t('puzzles.next')}</Button>
            ) : (
              <>
                <Button variant="secondary" disabled={!game.ready || game.hint !== null} onClick={game.showHint}>
                  {t('puzzles.hint')}
                </Button>
                <Button variant="secondary" disabled={!game.ready} onClick={game.showSolution}>
                  {t('puzzles.showSolution')}
                </Button>
              </>
            )}
          </div>
          {!over && <p className="text-xs text-text-muted">{t('puzzles.helpCounts')}</p>}
          {!rating && <p className="text-xs text-text-muted">{t('puzzles.signInForRating')}</p>}
          {puzzle.gameUrl && over && (
            <a href={puzzle.gameUrl} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">
              {t('puzzles.source')}
            </a>
          )}
        </Card>
      </div>
    </Container>
  )
}
