import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/** Moves in pairs (1. e4 e5 2. Nf3 Nc6...), scrolled to the latest. */
export function MoveList({ sans }: { sans: readonly string[] }) {
  const { t } = useTranslation()
  const end = useRef<HTMLLIElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [sans.length])

  const rows: { number: number; white: string; black?: string }[] = []
  sans.forEach((san, index) => {
    if (index % 2 === 0) rows.push({ number: index / 2 + 1, white: san })
    else rows[rows.length - 1]!.black = san
  })

  return (
    <div className="min-h-32 flex-1">
      <h2 className="mb-1 text-sm font-semibold text-text-muted">{t('game.moves')}</h2>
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
          <li ref={end} aria-hidden="true" />
        </ol>
      )}
    </div>
  )
}
