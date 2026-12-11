import { type ExplorerMove, explorerTotal } from '@chessforall/shared'
import { useTranslation } from 'react-i18next'
import { useExplorer } from './useExplorer'

type Props = {
  fen: string
  /** Called when a move is clicked; without it the list is read-only. */
  onPick?: (move: ExplorerMove) => void
  /** Inside another page: shows its own title. */
  compact?: boolean
}

/** Opening name and the moves most played from a position, with how those games ended. */
export function ExplorerPanel({ fen, onPick, compact = false }: Props) {
  const { t, i18n } = useTranslation()
  const state = useExplorer(fen)
  const number = new Intl.NumberFormat(i18n.language)

  return (
    <section aria-label={t('openings.explorer')} className="flex flex-col gap-2 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        {compact ? <h2 className="font-semibold text-text-muted">{t('openings.explorer')}</h2> : <span />}
        {state.status === 'ready' && (
          <span className="text-xs text-text-muted">{t('openings.games', { count: explorerTotal(state.data) })}</span>
        )}
      </div>
      {state.status === 'ready' && (
        <p className="font-semibold" data-testid="opening-name">
          {state.data.opening ? (
            <>
              <span className="mr-1 font-mono text-xs text-text-muted">{state.data.opening.eco}</span>
              {state.data.opening.name}
            </>
          ) : (
            <span className="font-normal text-text-muted">{t('openings.unnamed')}</span>
          )}
        </p>
      )}
      {state.status === 'loading' && <p className="text-text-muted">{t('openings.loading')}</p>}
      {state.status === 'error' && <p className="text-text-muted">{t('openings.error')}</p>}
      {state.status === 'ready' && state.data.moves.length === 0 && (
        <p className="text-text-muted">{t('openings.empty')}</p>
      )}
      {state.status === 'ready' && state.data.moves.length > 0 && (
        <table className="w-full">
          <thead>
            <tr className="text-xs text-text-muted">
              <th className="text-left font-semibold">{t('openings.move')}</th>
              <th className="text-right font-semibold">{t('openings.gamesHeader')}</th>
              <th className="w-1/2 pl-2 text-left font-semibold">{t('openings.results')}</th>
            </tr>
          </thead>
          <tbody>
            {state.data.moves.map((move) => {
              const total = explorerTotal(move)
              const pct = (n: number) => Math.round((n / total) * 100)
              return (
                <tr key={move.uci} className={onPick ? 'cursor-pointer hover:bg-surface-muted' : undefined} onClick={onPick ? () => onPick(move) : undefined}>
                  <td className="py-1 font-mono font-semibold">
                    {onPick ? (
                      <button type="button" className="hover:underline" title={move.opening?.name}>
                        {move.san}
                      </button>
                    ) : (
                      <span title={move.opening?.name}>{move.san}</span>
                    )}
                  </td>
                  <td className="py-1 text-right tabular-nums">{number.format(total)}</td>
                  <td className="py-1 pl-2">
                    <div
                      className="flex h-4 overflow-hidden rounded border border-gray-400 text-[10px] leading-[14px] font-semibold"
                      aria-label={t('openings.split', { white: pct(move.white), draws: pct(move.draws), black: pct(move.black) })}
                    >
                      <span className="bg-gray-50 text-center text-black" style={{ width: `${pct(move.white)}%` }}>
                        {pct(move.white) >= 20 ? `${pct(move.white)}%` : ''}
                      </span>
                      <span className="bg-gray-400 text-center text-black" style={{ width: `${pct(move.draws)}%` }}>
                        {pct(move.draws) >= 20 ? `${pct(move.draws)}%` : ''}
                      </span>
                      <span className="bg-gray-900 text-center text-white" style={{ width: `${pct(move.black)}%` }}>
                        {pct(move.black) >= 20 ? `${pct(move.black)}%` : ''}
                      </span>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
