import { useTranslation } from 'react-i18next'
import { Button, Card, Container } from '../components/ui'
import { useCurrentUser } from '../features/auth/session'
import { GameHistory } from '../features/history/GameHistory'

/** The signed-in user's finished games. */
export function GamesPage() {
  const { t } = useTranslation()
  const { user, loading } = useCurrentUser()

  if (loading) return null
  if (!user) {
    return (
      <Container className="py-10 sm:py-16">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('games.title')}</h1>
          <p className="mt-2 text-text-muted">{t('games.signIn')}</p>
          <Button to="/entrar" className="mt-4">
            {t('auth.signIn.title')}
          </Button>
        </Card>
      </Container>
    )
  }

  return (
    <Container className="py-6 sm:py-10">
      <Card className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold">{t('games.title')}</h1>
          <Button to="/analisar" variant="secondary" size="sm">
            {t('analysis.pgnImport')}
          </Button>
        </div>
        <GameHistory
          url="/api/me/games"
          userId={user.id}
          empty={
            <div className="rounded-lg bg-surface-muted p-4 text-sm">
              <p>{t('games.empty')}</p>
              <Button to="/jogar" size="sm" className="mt-3">
                {t('analysis.playFirst')}
              </Button>
            </div>
          }
        />
      </Card>
    </Container>
  )
}
