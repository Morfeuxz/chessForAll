import { type InputHTMLAttributes, useId } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  /** Short help text under the field. */
  hint?: string
}

/** Labeled text input of the design system. */
export function TextField({ label, hint, className = '', id, ...inputProps }: Props) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={inputId} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={inputId}
        aria-describedby={hintId}
        className="min-h-11 rounded-lg border border-border bg-surface px-3 text-base text-text placeholder:text-text-muted focus:border-primary"
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
