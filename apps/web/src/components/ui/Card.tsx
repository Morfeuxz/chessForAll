import type { HTMLAttributes } from 'react'

/** Caixa com fundo, borda e cantos arredondados. */
export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`rounded-xl border border-border bg-surface p-5 shadow-sm ${className}`} {...props} />
  )
}
