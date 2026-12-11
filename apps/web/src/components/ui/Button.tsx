import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'

type Variant = 'primary' | 'secondary' | 'ghost'
type Size = 'sm' | 'md' | 'lg'

type CommonProps = {
  variant?: Variant
  size?: Size
  className?: string
  children: ReactNode
}

// Com `to`, o Button vira um link do React Router (<a>), mantendo o mesmo visual.
type ButtonAsLink = CommonProps & Omit<LinkProps, keyof CommonProps | 'to'> & { to: LinkProps['to']; href?: undefined }

// Com `href`, vira um <a> comum: para baixar arquivos ou sair do app.
type ButtonAsAnchor = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps> & { href: string; to?: undefined }

// Sem `to`, é um <button> normal.
type ButtonAsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & { to?: undefined; href?: undefined }

export type ButtonProps = ButtonAsLink | ButtonAsAnchor | ButtonAsButton

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors ' +
  'disabled:pointer-events-none disabled:opacity-50'

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-primary-contrast hover:bg-primary-hover',
  secondary: 'border border-border bg-surface text-text hover:bg-surface-muted',
  ghost: 'text-text hover:bg-surface-muted',
}

const sizes: Record<Size, string> = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-11 px-4 text-base', // 44px: área de toque confortável no celular
  lg: 'min-h-12 px-6 text-lg',
}

/** Botão do design system. Use `to` para navegar entre páginas. */
export function Button(props: ButtonProps) {
  if (props.to !== undefined) {
    const { variant = 'primary', size = 'md', className = '', children, ...linkProps } = props
    return (
      <Link className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...linkProps}>
        {children}
      </Link>
    )
  }

  if (props.href !== undefined) {
    const { variant = 'primary', size = 'md', className = '', children, ...anchorProps } = props
    return (
      <a className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...anchorProps}>
        {children}
      </a>
    )
  }

  const { variant = 'primary', size = 'md', className = '', children, type = 'button', ...buttonProps } =
    props
  return (
    <button type={type} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...buttonProps}>
      {children}
    </button>
  )
}
