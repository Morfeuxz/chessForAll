import type { MoveQuality } from '@chessforall/shared'
import { useTranslation } from 'react-i18next'
import { MARKS } from '../analysis/marks'
import type { CoachCharacter } from './characters'

/** The coach's avatar and speech bubble above the board. */
export function CoachBubble({
  character,
  name,
  message,
  quality,
}: {
  character: CoachCharacter
  name: string
  message: string
  /** Quality of the move being talked about, for the label in the bubble. */
  quality: MoveQuality | null
}) {
  const { t } = useTranslation()
  const mark = quality ? MARKS[quality] : undefined
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className={`grid size-11 shrink-0 place-items-center rounded-full text-lg font-bold text-white ${character.className}`}
      >
        {character.initial}
      </span>
      <div className="relative min-h-11 flex-1 rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-2 shadow-sm">
        <p className="text-xs font-semibold text-text-muted">
          {name}
          {quality && (
            <span className={`ml-2 ${mark?.className ?? 'text-green-700 dark:text-green-400'}`}>
              {mark ? `${mark.symbol} ` : ''}
              {t(`analysis.kind.${quality}`)}
            </span>
          )}
        </p>
        <p aria-live="polite" className="text-sm">
          {message}
        </p>
      </div>
    </div>
  )
}
