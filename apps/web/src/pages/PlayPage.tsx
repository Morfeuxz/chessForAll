import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { useLocalGame } from '../features/local-game/useLocalGame'

/** Jogar: por enquanto, partida local entre duas pessoas no mesmo aparelho. */
export function PlayPage() {
  const { t } = useTranslation()
  const game = useLocalGame()
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const movesEnd = useRef<HTMLLIElement>(null)

  useEffect(() => {
    document.title = `${t('pages.play.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  useEffect(() => {
    movesEnd.current?.scrollIntoView({ block: 'nearest' })
  }, [game.history.length])

  const status = game.outcome
    ? game.outcome.kind === 'checkmate'
      ? t('game.status.checkmate', { winner: t(`game.side.${game.outcome.winner}`) })
      : t(`game.status.${game.outcome.kind}`)
    : game.inCheck
      ? t('game.status.check', { side: t(`game.side.${game.turn}`) })
      : t('game.status.toMove', { side: t(`game.side.${game.turn}`) })

  // Pairs of moves: 1. e4 e5, 2. Nf3 Nc6...
  const rows: { number: number; white: string; black?: string }[] = []
  game.history.forEach((move, index) => {
    if (index % 2 === 0) rows.push({ number: index / 2 + 1, white: move.san })
    else rows[rows.length - 1]!.black = move.san
  })

  return (
    <Container className="py-6 sm:py-10">
      <h1 className="sr-only">{t('pages.play.title')}</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="mx-auto w-full max-w-[min(100%,80vh)]">
          <ChessBoard game={game} orientation={orientation} />
        </div>

        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-bold">{t('game.local.title')}</h2>
            <p className="text-sm text-text-muted">{t('game.local.subtitle')}</p>
          </div>

          <p role="status" aria-live="polite" className="rounded-lg bg-surface-muted px-3 py-2 font-semibold">
            {status}
          </p>

          <div className="min-h-32 flex-1">
            <h3 className="mb-1 text-sm font-semibold text-text-muted">{t('game.moves')}</h3>
            {rows.length === 0 ? (
              <p className="text-sm text-text-muted">{t('game.noMoves')}</p>
            ) : (
              <ol className="max-h-72 overflow-y-auto font-mono text-sm">
                {rows.map((row) => (
                  <li key={row.number} className="grid grid-cols-[2.5rem_1fr_1fr] px-1 py-0.5 odd:bg-surface-muted">
                    <span className="text-text-muted">{row.number}.</span>
                    <span>{row.white}</span>
                    <span>{row.black ?? ''}</span>
                  </li>
                ))}
                <li ref={movesEnd} aria-hidden="true" />
              </ol>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" onClick={game.undo} disabled={game.history.length === 0}>
              {t('game.actions.undo')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            >
              {t('game.actions.flip')}
            </Button>
            <Button size="sm" onClick={game.reset} disabled={game.history.length === 0}>
              {t('game.actions.newGame')}
            </Button>
          </div>
        </Card>
      </div>
    </Container>
  )
}
