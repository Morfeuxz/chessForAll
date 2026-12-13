import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { BOT_LEVELS, type BotLevel } from '../features/engine/levels'
import { useBot } from '../features/engine/useBot'
import { MoveList } from '../features/game-ui/MoveList'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { OnlinePanel } from '../features/online/OnlinePanel'
import { useLocalGame } from '../features/local-game/useLocalGame'
import { playSound } from '../features/sound/player'

type Mode = 'computer' | 'local' | 'online'
type Side = 'white' | 'black'
type ColorChoice = Side | 'random'

const otherSide = (side: Side): Side => (side === 'white' ? 'black' : 'white')

/** Jogar: contra o computador (Stockfish no navegador) ou partida local no mesmo aparelho. */
export function PlayPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const game = useLocalGame()
  const [mode, setMode] = useState<Mode>('computer')
  const [level, setLevel] = useState<BotLevel>(2)
  const [colorChoice, setColorChoice] = useState<ColorChoice>('white')
  const [playerSide, setPlayerSide] = useState<Side>('white')
  const [orientation, setOrientation] = useState<Side>('white')

  const botSide = mode === 'computer' ? otherSide(playerSide) : null
  const bot = useBot(game, botSide, level)

  useEffect(() => {
    document.title = `${t('pages.play.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  function newGame(nextMode: Mode = mode, nextColor: ColorChoice = colorChoice) {
    const side: Side =
      nextColor === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : nextColor
    setMode(nextMode)
    setColorChoice(nextColor)
    setPlayerSide(side)
    setOrientation(nextMode === 'computer' ? side : 'white')
    game.reset()
    if (nextMode !== 'online') playSound('gameStart')
  }

  function undo() {
    // Against the computer, take back the bot's reply too, so it is the player's turn again.
    if (mode === 'computer') {
      const lastMoveByBot = game.history.length > 0 && game.turn === playerSide
      game.undo(lastMoveByBot ? 2 : 1)
    } else {
      game.undo()
    }
  }

  const sideName = (side: Side) => t(`game.side.${side}`)
  const status = game.outcome
    ? game.outcome.kind === 'checkmate'
      ? t('game.status.checkmate', { winner: sideName(game.outcome.winner) })
      : t(`game.status.${game.outcome.kind}`)
    : bot.thinking
      ? t('game.status.botThinking')
      : game.inCheck
        ? t('game.status.check', { side: sideName(game.turn) })
        : t('game.status.toMove', { side: sideName(game.turn) })

  const canUndo = mode === 'computer' ? game.history.length >= 1 && !bot.thinking : game.history.length > 0

  return (
    <Container className="py-6 sm:py-10">
      <h1 className="sr-only">{t('pages.play.title')}</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="mx-auto w-full max-w-[min(100%,80vh)]">
          <ChessBoard
            game={game}
            orientation={orientation}
            playerSide={mode === 'computer' ? playerSide : null}
            disabled={mode === 'online'}
          />
        </div>

        <Card className="flex flex-col gap-4">
          <div role="tablist" aria-label={t('game.mode.label')} className="grid grid-cols-3 gap-1 rounded-lg bg-surface-muted p-1">
            {(['computer', 'online', 'local'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => mode !== m && newGame(m)}
                className={`min-h-9 rounded-md text-sm font-semibold ${
                  mode === m ? 'bg-surface shadow-sm' : 'text-text-muted hover:text-text'
                }`}
              >
                {t(`game.mode.${m}`)}
              </button>
            ))}
          </div>

          {mode === 'computer' ? (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-text-muted">{t('game.bot.level')}</span>
                <select
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value) as BotLevel)}
                  className="min-h-9 rounded-md border border-border bg-surface px-2"
                >
                  {BOT_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {t('game.bot.levelOption', { level: l })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-text-muted">{t('game.bot.color')}</span>
                <select
                  value={colorChoice}
                  onChange={(e) => newGame('computer', e.target.value as ColorChoice)}
                  className="min-h-9 rounded-md border border-border bg-surface px-2"
                >
                  <option value="white">{t('game.side.white')}</option>
                  <option value="black">{t('game.side.black')}</option>
                  <option value="random">{t('game.bot.random')}</option>
                </select>
              </label>
            </div>
          ) : mode === 'online' ? (
            <OnlinePanel />
          ) : (
            <p className="text-sm text-text-muted">{t('game.local.subtitle')}</p>
          )}

          {mode !== 'online' && (
            <>
            <p role="status" aria-live="polite" className="rounded-lg bg-surface-muted px-3 py-2 font-semibold">
              {status}
            </p>
            {bot.error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {t('game.bot.error')}
              </p>
            )}

            <MoveList sans={game.history.map((m) => m.san)} />

            {game.outcome && game.history.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void navigate('/analisar', {
                    state: { analysis: { initialFen: game.history[0]!.before, moves: game.history.map((m) => m.lan) } },
                  })
                }
              >
                {t('analysis.analyzeGame')}
              </Button>
            )}

            <div className="grid grid-cols-3 gap-2">
              <Button variant="secondary" size="sm" onClick={undo} disabled={!canUndo}>
                {t('game.actions.undo')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setOrientation(otherSide)}>
                {t('game.actions.flip')}
              </Button>
              <Button size="sm" onClick={() => newGame()}>
                {t('game.actions.newGame')}
              </Button>
            </div>
            </>
          )}
        </Card>
      </div>
    </Container>
  )
}
