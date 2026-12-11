import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { RatingCards } from '../features/ratings/RatingCards'
import { BirthYearCard } from '../features/teachers/BirthYearCard'
import { TeacherApplicationCard } from '../features/teachers/TeacherApplicationCard'
import { authClient } from '../features/auth/client'
import { useCurrentUser } from '../features/auth/session'

/** Perfil simples (sem sessão, convida a entrar). Histórico de partidas e rating entram nas próximas tarefas. */
export function ProfilePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, loading } = useCurrentUser()

  useEffect(() => {
    document.title = `${t('profile.title')} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [t])

  if (!user) {
    if (loading) return null
    return (
      <Container className="py-10 sm:py-16">
        <Card className="mx-auto max-w-xl text-center">
          <h1 className="text-2xl font-extrabold">{t('profile.title')}</h1>
          <p className="mt-3 text-text-muted">{t('profile.signedOut')}</p>
          <Button to="/entrar" className="mt-6">
            {t('auth.signIn.title')}
          </Button>
        </Card>
      </Container>
    )
  }

  async function signOut() {
    await authClient.signOut()
    void navigate('/')
  }

  return (
    <Container className="py-10 sm:py-16">
      <Card className="mx-auto max-w-xl">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-contrast"
          >
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold">{user.displayName}</h1>
            <p className="text-sm text-text-muted">
              {user.isGuest ? t('profile.guest') : user.email}
            </p>
          </div>
        </div>

        {user.isGuest && (
          <div className="mt-6 rounded-lg bg-surface-muted p-4">
            <p className="text-sm">{t('profile.guestHint')}</p>
            <Button to="/cadastro" size="sm" className="mt-3">
              {t('auth.signUp.title')}
            </Button>
          </div>
        )}

        {!user.isGuest && (
          <div className="mt-6">
            <RatingCards />
          </div>
        )}

        {!user.isGuest && <BirthYearCard />}
        {!user.isGuest && <TeacherApplicationCard />}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button to="/partidas" variant="secondary">
            {t('games.title')}
          </Button>
          {!user.isGuest && (
            <Button to="/amigos" variant="secondary">
              {t('friends.title')}
            </Button>
          )}
          {user.username && (
            <Button to={`/@/${user.username}`} variant="ghost">
              {t('publicProfile.viewPublic')}
            </Button>
          )}
        </div>

        <p className="mt-6 text-sm text-text-muted">{t('profile.comingSoon')}</p>

        <Button variant="secondary" className="mt-6" onClick={() => void signOut()}>
          {t('auth.signOut')}
        </Button>
      </Card>
    </Container>
  )
}
