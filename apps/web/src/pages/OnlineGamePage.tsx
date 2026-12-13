import type { Color, GameState, PlayerInfo } from '@chessforall/shared'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { authClient } from '../features/auth/client'
import { useCurrentUser } from '../features/auth/session'
import { MoveList } from '../features/game-ui/MoveList'
import { ChessBoard } from '../features/local-game/ChessBoard'
import { type ClockSnapshot, displayedMs, formatClock } from '../features/online/clock'
import { ReportDialog } from '../features/moderation/ReportDialog'
import { GameChat } from '../features/online/GameChat'
import { useOnlineGame } from '../features/online/useOnlineGame'
import { playSound } from '../features/sound/player'

/** /jogar/:id: an online game by link, as a player or a spectator. */
export function OnlineGamePage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const { user } = useCurrentUser()
  const game = useOnlineGame(id, user?.id ?? null)
  const { state, myColor } = game
  const [flipped, setFlipped] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reporting, setReporting] = useState(false)
  const status = state?.status
  const lastStatus = useRef(status)

  // The start sound when the second player sits down (or on arrival at a fresh game).
  useEffect(() => {
    const before = lastStatus.current
    lastStatus.current = status
    if (status === 'started' && before !== 'started' && (state?.moves.length ?? 0) === 0) playSound('gameStart')
  }, [status, state?.moves.length])

  useEffect(() => {
    document.title = `${t('online.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  if (game.error?.code === 'not_found') {
    return (
      <Container className="py-16 text-center">
        <h1 className="text-2xl font-extrabold">{t('online.notFound')}</h1>
        <Button to="/jogar" className="mt-6">
          {t('online.newGame')}
        </Button>
      </Container>
    )
  }
  if (!state) return <Container className="py-16 text-center text-text-muted">{t('online.loading')}</Container>

  const bottom: Color = (myColor ?? 'white') === 'white' ? (flipped ? 'black' : 'white') : flipped ? 'white' : 'black'
  const top: Color = bottom === 'white' ? 'black' : 'white'
  const opponent = myColor === null ? null : state[myColor === 'white' ? 'black' : 'white']
  const link = `${window.location.origin}/jogar/${state.id}`
  const seatFree = state.status === 'waiting' && myColor === null
  const canAbort = myColor !== null && (state.status === 'waiting' || (state.status === 'started' && state.moves.length < 2))
  const playing = myColor !== null && state.status === 'started'
  const opponentOffersDraw = playing && state.drawOffer !== null && state.drawOffer !== myColor

  async function copyLink() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Container className="py-6 sm:py-10">
      <h1 className="sr-only">{t('online.title')}</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="mx-auto flex w-full max-w-[min(100%,74vh)] flex-col gap-2">
          <PlayerBar player={state[top]} color={top} state={state} snapshot={game.snapshot} turn={game.turn} mine={myColor === top} />
          <ChessBoard game={game.board} orientation={bottom} playerSide={myColor} disabled={myColor === null} />
          <PlayerBar player={state[bottom]} color={bottom} state={state} snapshot={game.snapshot} turn={game.turn} mine={myColor === bottom} />
        </div>

        <Card className="flex flex-col gap-4">
          <p role="status" aria-live="polite" className="rounded-lg bg-surface-muted px-3 py-2 font-semibold">
            {statusText(t, state, myColor, game.turn)}
          </p>
          <p className="-mt-2 text-xs text-text-muted">
            {t(state.rated ? 'online.rated' : 'online.casual')} · {t(`game.speed.${state.speed}`)}{' '}
            {state.timeControl.initialSeconds / 60}+{state.timeControl.incrementSeconds}
          </p>
          {game.connection === 'disconnected' && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('online.reconnecting')}
            </p>
          )}

          {state.status === 'waiting' && myColor !== null && (
            <div className="flex flex-col gap-2 text-sm">
              <p>{t('online.share')}</p>
              <input readOnly value={link} aria-label={t('online.link')} className="min-h-9 rounded-md border border-border bg-surface px-2 font-mono text-xs" onFocus={(e) => e.target.select()} />
              <Button size="sm" variant="secondary" onClick={() => void copyLink()}>
                {copied ? t('online.copied') : t('online.copy')}
              </Button>
            </div>
          )}

          {seatFree && !user && (
            <Button onClick={() => void authClient.signIn.anonymous()}>{t('online.joinAsGuest')}</Button>
          )}

          {opponentOffersDraw && (
            <div className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm">
              <p className="font-semibold">{t('online.drawOffered')}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" onClick={game.offerDraw}>
                  {t('online.acceptDraw')}
                </Button>
                <Button size="sm" variant="secondary" onClick={game.declineDraw}>
                  {t('online.declineDraw')}
                </Button>
              </div>
            </div>
          )}

          <MoveList sans={game.history.map((m) => m.san)} />

          {myColor !== null && user && (
            <GameChat messages={game.messages} myId={user.id} canWrite={!user.isGuest} send={game.sendChat} />
          )}

          <div className="grid grid-cols-3 gap-2">
            {canAbort ? (
              <Button variant="secondary" size="sm" onClick={game.abort}>
                {t('online.abort')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={!playing}
                onClick={() => window.confirm(t('online.resignConfirm')) && game.resign()}
              >
                {t('online.resign')}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={!playing || state.drawOffer === myColor || canAbort}
              onClick={game.offerDraw}
            >
              {state.drawOffer === myColor ? t('online.drawSent') : t('online.offerDraw')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setFlipped((f) => !f)}>
              {t('game.actions.flip')}
            </Button>
          </div>
          {opponent && !opponent.isGuest && user && !user.isGuest && (
            <button type="button" className="self-start text-xs text-text-muted hover:underline" onClick={() => setReporting(true)}>
              {t('report.opponent', { name: opponent.username })}
            </button>
          )}
          {reporting && opponent && (
            <ReportDialog username={opponent.username} gameId={state.id} onClose={() => setReporting(false)} />
          )}
          {game.over && (
            <div className="grid grid-cols-2 gap-2">
              <Button to={`/analisar/${state.id}`} size="sm" variant="secondary">
                {t('analysis.analyzeGame')}
              </Button>
              <Button to="/jogar" size="sm">
                {t('online.newGame')}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </Container>
  )
}

type T = ReturnType<typeof useTranslation>['t']

function statusText(t: T, state: GameState, myColor: Color | null, turn: Color): string {
  const side = (c: Color) => t(`game.side.${c}`)
  switch (state.status) {
    case 'waiting':
      return t('online.status.waiting')
    case 'started':
      if (myColor) return myColor === turn ? t('online.status.yourTurn') : t('online.status.theirTurn')
      return t('game.status.toMove', { side: side(turn) })
    case 'aborted':
      return t('online.status.aborted')
    default:
      if (state.winner) {
        const result = myColor ? (state.winner === myColor ? t('online.status.youWon') : t('online.status.youLost')) : t('online.status.won', { side: side(state.winner) })
        return `${result} ${t(`online.reason.${state.status}`)}`
      }
      return `${t('online.status.draw')} ${t(`online.reason.${state.status}`)}`
  }
}

/** Name and clock of one player. The clock ticks for the side to move. */
function RatingChange({ diff }: { diff: number }) {
  const tone = diff > 0 ? 'text-green-700 dark:text-green-400' : diff < 0 ? 'text-red-600 dark:text-red-400' : 'text-text-muted'
  return <span className={`shrink-0 text-sm font-semibold tabular-nums ${tone}`}>{diff > 0 ? `+${diff}` : diff}</span>
}

/** Under this, the user's own clock beeps once. */
const LOW_TIME_MS = 10_000

function PlayerBar(props: {
  player: PlayerInfo | null
  color: Color
  state: GameState
  snapshot: ClockSnapshot | null
  turn: Color
  /** The clock of the user's own side: it warns once when time runs low. */
  mine: boolean
}) {
  const { t } = useTranslation()
  const { player, color, state, snapshot, turn, mine } = props
  const [now, setNow] = useState(() => performance.now())
  const ticking = snapshot?.clock.running === true && turn === color && state.status === 'started'

  useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => setNow(performance.now()), 100)
    return () => clearInterval(timer)
  }, [ticking])

  const ms = snapshot ? displayedMs(snapshot, color, turn, ticking ? now : snapshot.receivedAt) : state.timeControl.initialSeconds * 1000
  const lowTimeWarned = useRef(false)

  useEffect(() => {
    if (!mine || !ticking) return
    if (ms <= LOW_TIME_MS && ms > 0 && !lowTimeWarned.current) {
      lowTimeWarned.current = true
      playSound('lowTime')
    } else if (ms > LOW_TIME_MS * 1.5) {
      lowTimeWarned.current = false // the increment brought time back: warn again next time
    }
  }, [mine, ticking, ms])
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className={`size-3 shrink-0 rounded-full border border-border ${color === 'white' ? 'bg-white' : 'bg-black'}`} />
        {player && !player.isGuest ? (
          // A new tab, so following the link does not leave the game.
          <a href={`/@/${player.username}`} target="_blank" rel="noreferrer" className="truncate font-semibold hover:underline">
            {player.username}
          </a>
        ) : (
          <span className="truncate font-semibold">{player ? player.username : t('online.emptySeat')}</span>
        )}
        {player?.isGuest && <span className="rounded bg-surface-muted px-1.5 text-xs text-text-muted">{t('profile.guest')}</span>}
        {player?.rating !== undefined && (
          <span className="shrink-0 text-sm tabular-nums text-text-muted">
            {player.rating}
            {player.provisional ? '?' : ''}
          </span>
        )}
        {state.ratingDiff && <RatingChange diff={state.ratingDiff[color]} />}
      </div>
      <span
        aria-label={t('online.clockOf', { side: t(`game.side.${color}`) })}
        className={`min-w-20 rounded-md px-2 py-1 text-right font-mono text-lg tabular-nums ${
          ticking ? 'bg-primary text-primary-contrast' : 'bg-surface-muted'
        } ${ms < 10_000 && state.status === 'started' ? 'text-red-600' : ''}`}
      >
        {formatClock(ms)}
      </span>
    </div>
  )
}
