import { useTranslation } from 'react-i18next'
import { formatEvaluation, whiteShare } from './game'
import type { Evaluation } from './types'

/** Vertical advantage bar; White's share grows from the bottom when White is at the bottom. */
export function EvalBar({ evaluation, orientation }: { evaluation: Evaluation | null; orientation: 'white' | 'black' }) {
  const { t } = useTranslation()
  const share = evaluation ? whiteShare(evaluation) : 0.5
  const percent = `${(share * 100).toFixed(1)}%`
  return (
    <div
      role="img"
      aria-label={evaluation ? t('analysis.evalLabel', { value: formatEvaluation(evaluation) }) : t('analysis.evalPending')}
      className={`relative flex w-6 shrink-0 overflow-hidden rounded-md border border-border bg-neutral-800 ${
        orientation === 'white' ? 'flex-col-reverse' : 'flex-col'
      }`}
    >
      <div className="bg-neutral-100 transition-[height] duration-300" style={{ height: percent }} />
      {evaluation && (
        <span
          className={`absolute inset-x-0 text-center text-[10px] font-bold ${
            share >= 0.5 === (orientation === 'white') ? 'bottom-1 text-neutral-800' : 'top-1 text-neutral-100'
          }`}
        >
          {formatEvaluation(evaluation).replace('+', '')}
        </span>
      )}
    </div>
  )
}
