import { useTranslation } from 'react-i18next'
import { Button, Container } from '../components/ui'

/** Página 404. */
export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <Container className="py-20 text-center">
      <h1 className="text-3xl font-extrabold">{t('pages.notFound.title')}</h1>
      <p className="mt-3 text-text-muted">{t('pages.notFound.text')}</p>
      <Button to="/" className="mt-6">
        {t('pages.backHome')}
      </Button>
    </Container>
  )
}
