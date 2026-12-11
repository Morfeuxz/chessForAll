import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'

type Props = {
  /** Chave do título em src/locales, ex.: "pages.play.title" */
  titleKey: string
}

/** Página provisória ("em breve") usada por Jogar, Analisar, Aprender e Puzzles. */
export function ComingSoonPage({ titleKey }: Props) {
  const { t } = useTranslation()
  const title = t(titleKey)

  // Atualiza o título da aba do navegador
  useEffect(() => {
    document.title = `${title} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [title])

  return (
    <Container className="py-12 sm:py-20">
      <Card className="mx-auto max-w-xl text-center">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        <p className="mt-3 inline-block rounded-full bg-surface-muted px-3 py-1 text-sm font-semibold text-primary">
          {t('pages.comingSoon')}
        </p>
        <p className="mt-4 text-text-muted">{t('pages.comingSoonText')}</p>
        <Button to="/" variant="secondary" className="mt-6">
          {t('pages.backHome')}
        </Button>
      </Card>
    </Container>
  )
}
