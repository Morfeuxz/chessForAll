import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { MARKS } from '../features/analysis/marks'
import { COACH_CHARACTERS, type CoachCharacterId } from '../features/coach/characters'
import { CoachBubble } from '../features/coach/CoachBubble'
import { sayLines } from '../features/coach/say'
import { useCoach } from '../features/coach/useCoach'
import { BOT_LEVELS, type BotLevel } from '../features/engine/levels'
import { useBot } from '../features/engine/useBot'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { useLocalGame } from '../features/local-game/useLocalGame'

type Side = 'white' | 'black'
const otherSide = (side: Side): Side => (side === 'white' ? 'black' : 'white')

/** Jogar com treinador: partida contra o computador com comentários a cada lance. */
export function CoachPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const game = useLocalGame()
  const [characterId, setCharacterId] = useState<CoachCharacterId>('nina')
  const character = COACH_CHARACTERS.find((c) => c.id === characterId) ?? COACH_CHARACTERS[0]
  const [level, setLevel] = useState<BotLevel>(character.level)
  const [playerSide, setPlayerSide] = useState<Side>('white')
  const [orientation, setOrientation] = useState<Side>('white')
  const [hintPly, setHintPly] = useState<number | null>(null)

  const bot = useBot(game, otherSide(playerSide), level)
  const coach = useCoach(game.history, playerSide, true)

  useEffect(() => {
    document.title = `${t('coach.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  function newGame(side: Side = playerSide) {
    setPlayerSide(side)
    setOrientation(side)
    setHintPly(null)
    game.reset()
  }

  function pickCharacter(id: CoachCharacterId) {
    const next = COACH_CHARACTERS.find((c) => c.id === id)
    if (!next) return
    setCharacterId(id)
    setLevel(next.level)
  }

  function undo() {
    const lastMoveByBot = game.history.length > 0 && game.turn === playerSide
    game.undo(lastMoveByBot ? 2 : 1)
    setHintPly(null)
  }

  const plies = game.history.length
  const lastJudged = useMemo(() => {
    for (let ply = coach.moves.length - 1; ply >= 0; ply--) {
      const move = coach.moves[ply]
      if (move) return move
      if (game.history[ply] && game.history[ply]!.color === playerSide[0]) return null
    }
    return null
  }, [coach.moves, game.history, playerSide])
  const lastPlayerPly = useMemo(() => {
    for (let ply = plies - 1; ply >= 0; ply--) if (game.history[ply]!.color === playerSide[0]) return ply
    return -1
  }, [game.history, plies, playerSide])

  const showHint = hintPly === plies && coach.hint !== null
  const name = t(`coach.characters.${character.id}.name`)

  let message: string
  if (showHint) {
    message = sayLines(t, coach.hint!.lines, plies, i18n.language)
  } else if (game.outcome && !(game.outcome.kind === 'checkmate' && game.outcome.winner === playerSide)) {
    message =
      game.outcome.kind === 'checkmate' ? t('coach.ui.lost') : t('coach.ui.draw')
  } else if (lastPlayerPly === -1) {
    message = t(`coach.characters.${character.id}.greeting`)
  } else if (lastJudged && lastJudged.ply === lastPlayerPly) {
    message = sayLines(t, lastJudged.lines, lastJudged.ply, i18n.language)
  } else {
    message = t('coach.ui.thinking')
  }

  const lastBad = lastJudged && lastJudged.ply === lastPlayerPly && lastJudged.bestUci && !showHint ? lastJudged : null
  const arrows = lastBad
    ? [{ startSquare: lastBad.bestUci!.slice(0, 2), endSquare: lastBad.bestUci!.slice(2, 4), color: 'rgba(34, 160, 90, 0.8)' }]
    : undefined

  const sideName = (side: Side) => t(`game.side.${side}`)
  const status = game.outcome
    ? game.outcome.kind === 'checkmate'
      ? t('game.status.checkmate', { winner: sideName(game.outcome.winner) })
      : t(`game.status.${game.outcome.kind}`)
    : bot.thinking
      ? t('game.status.botThinking')
      : t('game.status.toMove', { side: sideName(game.turn) })

  const playerTurn = !game.outcome && game.turn === playerSide && !bot.thinking

  return (
    <Container className="py-6 sm:py-10">
      <h1 className="sr-only">{t('coach.title')}</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto flex w-full max-w-[min(100%,80vh)] flex-col gap-3">
          <CoachBubble character={character} name={name} message={message} quality={showHint ? null : (lastBad ?? lastJudged)?.quality ?? null} />
          <ChessBoard
            game={game}
            orientation={orientation}
            playerSide={playerSide}
            arrows={arrows}
            highlights={showHint ? [coach.hint!.from] : undefined}
          />
        </div>

        <Card className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-text-muted">{t('coach.ui.pickCoach')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {COACH_CHARACTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === characterId}
                  onClick={() => pickCharacter(c.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-xs ${
                    c.id === characterId ? 'border-primary bg-surface-muted' : 'border-border hover:bg-surface-muted'
                  }`}
                >
                  <span aria-hidden className={`grid size-9 place-items-center rounded-full font-bold text-white ${c.className}`}>
                    {c.initial}
                  </span>
                  <span className="font-semibold">{t(`coach.characters.${c.id}.name`)}</span>
                  <span className="text-text-muted">{t(`coach.characters.${c.id}.style`)}</span>
                </button>
              ))}
            </div>
          </fieldset>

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
                value={playerSide}
                onChange={(e) => newGame(e.target.value as Side)}
                className="min-h-9 rounded-md border border-border bg-surface px-2"
              >
                <option value="white">{t('game.side.white')}</option>
                <option value="black">{t('game.side.black')}</option>
              </select>
            </label>
          </div>

          <p role="status" aria-live="polite" className="rounded-lg bg-surface-muted px-3 py-2 font-semibold">
            {status}
          </p>
          {bot.error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('game.bot.error')}
            </p>
          )}

          <CoachedMoveList sans={game.history.map((m) => m.san)} marks={coach.moves.map((m) => m?.quality ?? null)} />

          {game.outcome && plies > 0 && (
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

          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => setHintPly(plies)} disabled={!playerTurn || coach.hint === null}>
              {t('coach.ui.hint')}
            </Button>
            <Button size="sm" variant="secondary" onClick={undo} disabled={plies === 0 || bot.thinking}>
              {t('coach.ui.undo')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setOrientation(otherSide)}>
              {t('game.actions.flip')}
            </Button>
            <Button size="sm" onClick={() => newGame()}>
              {t('game.actions.newGame')}
            </Button>
          </div>
        </Card>
      </div>
    </Container>
  )
}

/** Moves in pairs with the coach's marks (!!, ?!, ?, ??) on the player's moves. */
function CoachedMoveList({ sans, marks }: { sans: readonly string[]; marks: readonly (keyof typeof MARKS | null)[] }) {
  const { t } = useTranslation()
  const rows: { number: number; cells: { san: string; ply: number }[] }[] = []
  sans.forEach((san, ply) => {
    if (ply % 2 === 0) rows.push({ number: ply / 2 + 1, cells: [] })
    rows[rows.length - 1]!.cells.push({ san, ply })
  })
  return (
    <div className="min-h-24 flex-1">
      <h2 className="mb-1 text-sm font-semibold text-text-muted">{t('game.moves')}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">{t('game.noMoves')}</p>
      ) : (
        <ol className="max-h-60 overflow-y-auto font-mono text-sm">
          {rows.map((row) => (
            <li key={row.number} className="grid grid-cols-[2.5rem_1fr_1fr] px-1 py-0.5 odd:bg-surface-muted">
              <span className="text-text-muted">{row.number}.</span>
              {row.cells.map(({ san, ply }) => {
                const mark = marks[ply] ? MARKS[marks[ply]!] : undefined
                return (
                  <span key={ply}>
                    {san}
                    {mark && <span className={`ml-0.5 font-bold ${mark.className}`}>{mark.symbol}</span>}
                  </span>
                )
              })}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
