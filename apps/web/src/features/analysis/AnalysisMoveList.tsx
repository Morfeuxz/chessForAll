import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnalyzedPosition } from './game'
import { MARKS } from './marks'
import type { MoveClassification } from './types'


/** Moves in pairs, each with its mark; clicking one shows that position. */
export function AnalysisMoveList(props: {
  positions: readonly AnalyzedPosition[]
  classifications: readonly (MoveClassification | null)[]
  current: number
  onSelect: (index: number) => void
}) {
  const { t } = useTranslation()
  const { positions, classifications, current, onSelect } = props
  const active = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const rows: number[][] = []
  for (let index = 1; index < positions.length; index++) {
    const blackFirst = index === 1 && positions[1]!.move!.mover === 'black'
    if (blackFirst) rows.push([0, index])
    else if (positions[index]!.move!.mover === 'white') rows.push([index])
    else rows[rows.length - 1]!.push(index)
  }
  const firstNumber = Number(positions[0]!.fen.split(' ')[5] ?? 1)

  const cell = (index: number) => {
    if (index === 0) return <span />
    const mark = MARKS[classifications[index] ?? 'best']
    return (
      <button
        ref={index === current ? active : undefined}
        type="button"
        aria-current={index === current}
        onClick={() => onSelect(index)}
        className={`rounded px-1 text-left hover:bg-surface ${index === current ? 'bg-primary text-primary-contrast hover:bg-primary' : ''}`}
      >
        {positions[index]!.move!.san}
        {mark && <span className={index === current ? '' : mark.className}>{mark.symbol}</span>}
      </button>
    )
  }

  return (
    <div className="min-h-32 flex-1">
      <h2 className="mb-1 text-sm font-semibold text-text-muted">{t('game.moves')}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">{t('game.noMoves')}</p>
      ) : (
        <ol className="max-h-72 overflow-y-auto font-mono text-sm">
          {rows.map((row, i) => (
            <li key={row[0] ?? i} className="grid grid-cols-[2.5rem_1fr_1fr] px-1 py-0.5 odd:bg-surface-muted">
              <span className="text-text-muted">{firstNumber + i}.</span>
              {cell(row[0]!)}
              {row[1] !== undefined ? cell(row[1]) : <span />}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
