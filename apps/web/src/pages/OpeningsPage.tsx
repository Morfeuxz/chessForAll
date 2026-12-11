import type { ExplorerMove } from '@chessforall/shared'
import type { Square } from 'chess.js'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { type PromotionPiece, useLocalGame } from '../features/local-game/useLocalGame'
import { ExplorerPanel } from '../features/openings/ExplorerPanel'

/** /aberturas: walk the opening tree of the platform's games on a board. */
export function OpeningsPage() {
  const { t } = useTranslation()
  const game = useLocalGame()
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')

  function pick(move: ExplorerMove) {
    game.play({
      from: move.uci.slice(0, 2) as Square,
      to: move.uci.slice(2, 4) as Square,
      ...(move.uci[4] ? { promotion: move.uci[4] as PromotionPiece } : {}),
    })
  }

  return (
    <Container className="py-6 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="mx-auto w-full max-w-[min(100%,78vh)]">
          <ChessBoard game={game} orientation={orientation} />
        </div>
        <Card className="flex flex-col gap-4">
          <div>
            <h1 className="text-xl font-extrabold">{t('openings.title')}</h1>
            <p className="text-sm text-text-muted">{t('openings.intro')}</p>
          </div>

          <ol className="flex min-h-6 flex-wrap gap-x-2 gap-y-1 font-mono text-sm" aria-label={t('openings.line')}>
            {game.history.map((move, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="rounded px-1 hover:bg-surface-muted"
                  onClick={() => game.undo(game.history.length - 1 - i)}
                >
                  {i % 2 === 0 && <span className="text-text-muted">{i / 2 + 1}.</span>}
                  {move.san}
                </button>
              </li>
            ))}
          </ol>

          <ExplorerPanel fen={game.fen} onPick={pick} />

          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" onClick={() => game.undo(1)} disabled={game.history.length === 0}>
              {t('openings.back')}
            </Button>
            <Button variant="secondary" size="sm" onClick={game.reset} disabled={game.history.length === 0}>
              {t('openings.reset')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              aria-label={t('game.actions.flip')}
            >
              ⇅
            </Button>
          </div>
          <p className="text-xs text-text-muted">{t('openings.credits')}</p>
        </Card>
      </div>
    </Container>
  )
}
