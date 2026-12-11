import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'

// Destaques mostrados abaixo da missão
const FEATURES = [
  { key: 'play', icon: '♟' },
  { key: 'analyze', icon: '♝' },
  { key: 'learn', icon: '♛' },
] as const

/** Página inicial: missão do projeto e botão para jogar. */
export function HomePage() {
  const { t } = useTranslation()

  return (
    <Container className="py-12 sm:py-20">
      <section className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">{t('home.title')}</h1>
        <p className="mt-6 text-lg text-pretty text-text-muted">{t('home.mission')}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button to="/jogar" size="lg">
            {t('home.playNow')}
          </Button>
          <Button to="/aprender" size="lg" variant="secondary">
            {t('home.learnMore')}
          </Button>
        </div>
      </section>

      <ul className="mt-16 grid gap-4 sm:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.key}>
            <Card className="h-full">
              <span aria-hidden="true" className="text-3xl text-primary">
                {f.icon}
              </span>
              <h2 className="mt-2 text-lg font-bold">{t(`home.features.${f.key}.title`)}</h2>
              <p className="mt-1 text-text-muted">{t(`home.features.${f.key}.text`)}</p>
            </Card>
          </li>
        ))}
      </ul>
    </Container>
  )
}
