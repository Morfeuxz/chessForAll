import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { ChallengeNotices } from '../../features/friends/ChallengeNotices'
import { Footer } from './Footer'
import { Header } from './Header'

/** Estrutura comum a todas as páginas: cabeçalho, conteúdo e rodapé. */
export function Layout() {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Link escondido que aparece no foco: pula direto para o conteúdo (teclado/leitor de tela) */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-contrast"
      >
        {t('app.skipToContent')}
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <Footer />
      <ChallengeNotices />
    </div>
  )
}
