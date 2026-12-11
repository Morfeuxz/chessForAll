import type { HTMLAttributes } from 'react'

/** Centraliza o conteúdo e limita a largura em telas grandes. */
export function Container({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${className}`} {...props} />
}
