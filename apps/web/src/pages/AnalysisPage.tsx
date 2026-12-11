import { EXPLORER_MAX_PLIES, type GameState } from '@chessforall/shared'
import { Chess, type Square } from 'chess.js'
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { AnalysisMoveList } from '../features/analysis/AnalysisMoveList'
import { MARKS } from '../features/analysis/marks'
import { EvalBar } from '../features/analysis/EvalBar'
import { type AnalyzedPosition, classifyAt, countMistakes, formatEvaluation, positionsOf } from '../features/analysis/game'
import { type AnalysisSource, downloadText, parsePgn, toPgn } from '../features/analysis/pgn'
import { useGameAnalysis } from '../features/analysis/useGameAnalysis'
import { type BoardGame, ChessBoard } from '../features/local-game/ChessBoard'
import { ExplorerPanel } from '../features/openings/ExplorerPanel'

export function AnalysisPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const location = useLocation()
  const fromState = (location.state as { analysis?: AnalysisSource } | null)?.analysis ?? null
  const [loaded, setLoaded] = useState<{ id: string; source: AnalysisSource | null } | null>(null)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    fetch(`/api/games/${encodeURIComponent(id)}`)
      .then((response) => (response.ok ? (response.json() as Promise<GameState>) : null))
      .then(
        (game) => {
          if (cancelled) return
          const source = game
            ? { initialFen: game.initialFen, moves: game.moves, white: game.white?.username, black: game.black?.username }
            : null
          setLoaded({ id, source })
        },
        () => !cancelled && setLoaded({ id, source: null }),
      )
    return () => {
      cancelled = true
    }
  }, [id])

  const source = id ? (loaded?.id === id ? loaded.source : undefined) : fromState
  if (source === undefined) return <Container className="py-10 text-center text-text-muted">{t('online.loading')}</Container>
  if (source === null) return <PickGame notFound={id !== undefined} />
  return <Analysis key={id ?? location.key} source={source} gameId={id ?? null} />
}

/** Without a game: explain where games come from and accept a game link. */
function PickGame({ notFound }: { notFound: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [pgn, setPgn] = useState('')
  const [pgnInvalid, setPgnInvalid] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const gameId = value.trim().split('/').filter(Boolean).at(-1)
    if (gameId) void navigate(`/analisar/${gameId}`)
  }

  function importPgn(event: FormEvent) {
    event.preventDefault()
    const analysis = parsePgn(pgn)
    setPgnInvalid(analysis === null)
    if (analysis) void navigate('/analisar', { state: { analysis } })
  }

  return (
    <Container className="py-10 sm:py-16">
      <Card className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-2xl font-extrabold">{t('analysis.title')}</h1>
        {notFound && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('online.notFound')}
          </p>
        )}
        <p className="text-sm text-text-muted">{t('analysis.intro')}</p>
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('analysis.linkLabel')}
            placeholder={t('analysis.linkPlaceholder')}
            className="min-h-10 flex-1 rounded-md border border-border bg-surface px-3 text-sm"
          />
          <Button type="submit">{t('analysis.open')}</Button>
        </form>
        <form onSubmit={importPgn} className="flex flex-col gap-2">
          <label htmlFor="pgn" className="text-sm font-semibold text-text-muted">
            {t('analysis.pgnLabel')}
          </label>
          <textarea
            id="pgn"
            value={pgn}
            onChange={(e) => setPgn(e.target.value)}
            rows={5}
            placeholder={'[White "…"]\n\n1. e4 e5 2. Nf3 …'}
            className="rounded-md border border-border bg-surface p-2 font-mono text-xs"
          />
          {pgnInvalid && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {t('analysis.pgnInvalid')}
            </p>
          )}
          <Button type="submit" variant="secondary" disabled={pgn.trim() === ''}>
            {t('analysis.pgnImport')}
          </Button>
        </form>
        <Button to="/jogar" variant="secondary">
          {t('analysis.playFirst')}
        </Button>
      </Card>
    </Container>
  )
}

/** Read-only board for one position of the game. */
function viewOf(position: AnalyzedPosition): BoardGame {
  const chess = new Chess(position.fen)
  return {
    fen: position.fen,
    turn: chess.turn() === 'w' ? 'white' : 'black',
    inCheck: chess.inCheck(),
    history: position.move ? [position.move] : [],
    outcome: null,
    play: () => false,
    needsPromotion: () => false,
    legalTargets: () => [],
    pieceAt: (square: Square) => chess.get(square) ?? undefined,
  }
}

function Analysis({ source, gameId }: { source: AnalysisSource; gameId: string | null }) {
  const { t } = useTranslation()
  const positions = useMemo(() => positionsOf(source.initialFen, source.moves), [source])
  const analysis = useGameAnalysis(positions)
  const [index, setIndex] = useState(0)
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const last = positions.length - 1

  const go = useCallback((next: number) => setIndex(Math.max(0, Math.min(last, next))), [last])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return
      if (event.key === 'ArrowLeft') go(index - 1)
      else if (event.key === 'ArrowRight') go(index + 1)
      else if (event.key === 'Home') go(0)
      else if (event.key === 'End') go(last)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, last])

  const classifications = useMemo(
    () => positions.map((_, i) => classifyAt(positions, analysis.evaluations, analysis.bestMoves, i)),
    [positions, analysis],
  )
  const mistakes = countMistakes(positions, classifications)
  const position = positions[index]!
  const evaluation = analysis.evaluations[index] ?? null
  const best = analysis.bestMoves[index] ?? null
  const bestSan = useMemo(() => {
    if (!best) return null
    try {
      return new Chess(position.fen).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
    } catch {
      return null
    }
  }, [best, position.fen])
  const playedMark = MARKS[classifications[index] ?? 'best']
  const previousBest = index > 0 ? analysis.bestMoves[index - 1] : null
  const previousBestSan = useMemo(() => {
    if (!previousBest || !playedMark) return null
    try {
      const before = positions[index - 1]!.fen
      return new Chess(before).move({ from: previousBest.slice(0, 2), to: previousBest.slice(2, 4), promotion: previousBest[4] }).san
    } catch {
      return null
    }
  }, [previousBest, playedMark, positions, index])

  const arrows = best ? [{ startSquare: best.slice(0, 2), endSquare: best.slice(2, 4), color: 'rgba(34, 139, 34, 0.75)' }] : []
  const analysing = analysis.done < positions.length

  return (
    <Container className="py-6 sm:py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="mx-auto flex w-full max-w-[min(100%,78vh)] gap-2">
          <EvalBar evaluation={evaluation} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <ChessBoard game={viewOf(position)} orientation={orientation} disabled arrows={arrows} />
          </div>
        </div>

        <Card className="flex flex-col gap-4">
          <div>
            <h1 className="text-xl font-extrabold">{t('analysis.title')}</h1>
            {(source.white || source.black) && (
              <p className="text-sm text-text-muted">
                {source.white ?? '?'} × {source.black ?? '?'}
              </p>
            )}
          </div>

          {analysing ? (
            <div role="status" className="flex flex-col gap-1 text-sm">
              <span>{t('analysis.progress', { done: analysis.done, total: positions.length })}</span>
              <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${(analysis.done / positions.length) * 100}%` }} />
              </div>
            </div>
          ) : (
            <table className="text-sm">
              <thead>
                <tr className="text-text-muted">
                  <th className="text-left font-semibold" />
                  <th className="font-semibold">{t('game.side.white')}</th>
                  <th className="font-semibold">{t('game.side.black')}</th>
                </tr>
              </thead>
              <tbody>
                {(['inaccuracy', 'mistake', 'blunder'] as const).map((kind) => (
                  <tr key={kind}>
                    <td className={MARKS[kind]!.className}>
                      {MARKS[kind]!.symbol} {t(`analysis.kind.${kind}`)}
                    </td>
                    <td className="text-center tabular-nums">{mistakes.white[kind]}</td>
                    <td className="text-center tabular-nums">{mistakes.black[kind]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="rounded-lg bg-surface-muted p-3 text-sm" aria-live="polite">
            {position.terminal ? (
              <p className="font-semibold">{t('analysis.over', { result: position.terminal.result })}</p>
            ) : evaluation ? (
              <p>
                <span className="font-mono font-bold">{formatEvaluation(evaluation)}</span>
                {bestSan && <span className="text-text-muted"> · {t('analysis.best', { move: bestSan })}</span>}
              </p>
            ) : (
              <p className="text-text-muted">{t('analysis.evalPending')}</p>
            )}
            {position.move && playedMark && (
              <p className={`mt-1 font-semibold ${playedMark.className}`}>
                {position.move.san}
                {playedMark.symbol} {t(`analysis.kind.${classifications[index]}`)}
                {previousBestSan && previousBestSan !== position.move.san && (
                  <span className="font-normal text-text-muted"> · {t('analysis.wasBest', { move: previousBestSan })}</span>
                )}
              </p>
            )}
          </div>

          {gameId ? (
            <Button href={`/api/games/${encodeURIComponent(gameId)}/pgn`} download variant="secondary" size="sm">
              {t('analysis.downloadPgn')}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => downloadText('chessforall.pgn', toPgn(source))}>
              {t('analysis.downloadPgn')}
            </Button>
          )}

          {index < EXPLORER_MAX_PLIES && !position.terminal && <ExplorerPanel fen={position.fen} compact />}

          <AnalysisMoveList positions={positions} classifications={classifications} current={index} onSelect={setIndex} />

          <div className="grid grid-cols-5 gap-2">
            <Button variant="secondary" size="sm" onClick={() => go(0)} aria-label={t('analysis.first')}>
              «
            </Button>
            <Button variant="secondary" size="sm" onClick={() => go(index - 1)} aria-label={t('analysis.previous')}>
              ‹
            </Button>
            <Button variant="secondary" size="sm" onClick={() => go(index + 1)} aria-label={t('analysis.next')}>
              ›
            </Button>
            <Button variant="secondary" size="sm" onClick={() => go(last)} aria-label={t('analysis.last')}>
              »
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
        </Card>
      </div>
    </Container>
  )
}
