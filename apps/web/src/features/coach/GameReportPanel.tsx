import { MOVE_QUALITIES, type Side } from '@chessforall/shared'
import { useTranslation } from 'react-i18next'
import { MARKS } from '../analysis/marks'
import type { GameReport } from './report'

const SIDES: Side[] = ['white', 'black']

/** End-of-game report: accuracy, moves by quality, advantage graph and decisive moments. */
export function GameReportPanel({
  report,
  current,
  onSelect,
}: {
  report: GameReport
  current: number
  onSelect: (index: number) => void
}) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="report-title" className="flex flex-col gap-3">
      <h2 id="report-title" className="text-sm font-semibold text-text-muted">
        {t('report.title')}
      </h2>

      <div className="grid grid-cols-2 gap-2">
        {SIDES.map((side) => (
          <div key={side} className="rounded-lg bg-surface-muted px-3 py-2 text-center">
            <p className="text-xs text-text-muted">{t('report.accuracyOf', { side: t(`game.side.${side}`) })}</p>
            <p className="text-2xl font-extrabold tabular-nums">
              {report.summary[side].accuracy === null ? '–' : report.summary[side].accuracy!.toFixed(1)}
            </p>
          </div>
        ))}
      </div>

      <EvalGraph curve={report.curve} current={current} onSelect={onSelect} />

      <table className="text-sm">
        <thead>
          <tr className="text-text-muted">
            <th className="text-left font-semibold" />
            <th className="font-semibold">{t('game.side.white')}</th>
            <th className="font-semibold">{t('game.side.black')}</th>
          </tr>
        </thead>
        <tbody>
          {MOVE_QUALITIES.map((quality) => (
            <tr key={quality}>
              <td className={MARKS[quality]?.className ?? ''}>
                {MARKS[quality] ? `${MARKS[quality]!.symbol} ` : ''}
                {t(`analysis.kind.${quality}`)}
              </td>
              <td className="text-center tabular-nums">{report.summary.white.counts[quality]}</td>
              <td className="text-center tabular-nums">{report.summary.black.counts[quality]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div>
        <h3 className="mb-1 text-sm font-semibold text-text-muted">{t('report.moments')}</h3>
        {report.moments.length === 0 ? (
          <p className="text-sm text-text-muted">{t('report.noMoments')}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {report.moments.map((moment) => {
              const mark = MARKS[moment.quality]
              const number = Math.ceil(moment.index / 2)
              return (
                <li key={moment.index}>
                  <button
                    type="button"
                    onClick={() => onSelect(moment.index)}
                    className="w-full rounded-md px-2 py-1 text-left hover:bg-surface-muted"
                  >
                    <span className="font-mono">
                      {number}
                      {moment.mover === 'white' ? '.' : '…'} {moment.san}
                    </span>
                    {mark && <span className={`ml-1 font-bold ${mark.className}`}>{mark.symbol}</span>}
                    {moment.best && <span className="text-text-muted"> · {t('analysis.wasBest', { move: moment.best })}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

/** White's winning chance over the game; click a point to see that position. */
function EvalGraph({ curve, current, onSelect }: { curve: readonly (number | null)[]; current: number; onSelect: (index: number) => void }) {
  const { t } = useTranslation()
  const width = 300
  const height = 80
  const step = curve.length > 1 ? width / (curve.length - 1) : width
  const points = curve.map((value, index) => `${(index * step).toFixed(1)},${(height - ((value ?? 50) / 100) * height).toFixed(1)}`)
  const area = `0,${height} ${points.join(' ')} ${((curve.length - 1) * step).toFixed(1)},${height}`
  return (
    <svg
      role="img"
      aria-label={t('report.graph')}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-20 w-full cursor-pointer rounded-md bg-neutral-800"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        const index = Math.round(((event.clientX - box.left) / box.width) * (curve.length - 1))
        onSelect(Math.max(0, Math.min(curve.length - 1, index)))
      }}
    >
      <polygon points={area} className="fill-neutral-100" />
      <line x1="0" x2={width} y1={height / 2} y2={height / 2} className="stroke-neutral-400" strokeWidth="0.5" />
      <line
        x1={current * step}
        x2={current * step}
        y1="0"
        y2={height}
        className="stroke-primary"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
