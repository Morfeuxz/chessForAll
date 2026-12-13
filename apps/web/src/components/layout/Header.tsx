import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router'
import { Container } from '../ui'
import { AccountMenu } from './AccountMenu'
import { NAV_ITEMS } from './navItems'
import { SoundToggle } from '../../features/sound/SoundToggle'
import { ThemeToggle } from './ThemeToggle'

// Estilo do link do menu; o link da página atual fica destacado
const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-lg px-3 py-2 font-medium transition-colors ${
    isActive ? 'bg-surface-muted text-primary' : 'text-text hover:bg-surface-muted'
  }`

/** Cabeçalho com logo, menu, botão de tema e menu hambúrguer no celular. */
export function Header() {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  // Fecha o menu do celular com a tecla Esc
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        {/* Logo em texto */}
        <Link to="/" className="text-xl font-extrabold tracking-tight text-text">
          chess<span className="text-primary">ForAll</span>
        </Link>

        {/* Menu de desktop (escondido no celular) */}
        <nav aria-label={t('nav.label')} className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className={navLinkClass}>
                  {t(item.labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1">
          <div className="hidden md:block">
            <AccountMenu />
          </div>
          <SoundToggle />
          <ThemeToggle />

          {/* Botão hambúrguer (só no celular) */}
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-text hover:bg-surface-muted md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </Container>

      {/* Menu do celular, aberto pelo hambúrguer */}
      {menuOpen && (
        <nav id="mobile-menu" aria-label={t('nav.label')} className="border-t border-border bg-surface md:hidden">
          <Container className="py-2">
            <ul className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  {/* Fecha o menu ao escolher uma página */}
                  <NavLink to={item.to} className={navLinkClass} onClick={() => setMenuOpen(false)}>
                    {t(item.labelKey)}
                  </NavLink>
                </li>
              ))}
              <li className="border-t border-border pt-1">
                <AccountMenu onNavigate={() => setMenuOpen(false)} />
              </li>
            </ul>
          </Container>
        </nav>
      )}
    </header>
  )
}
