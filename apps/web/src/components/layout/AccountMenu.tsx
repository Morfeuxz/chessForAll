import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCurrentUser } from '../../features/auth/session'
import { useServerConfig } from '../../features/auth/useServerConfig'

/** Header link: "Entrar" when signed out, the user's name (to the profile) when signed in. */
export function AccountMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const { config } = useServerConfig()
  const { user, loading } = useCurrentUser()

  if (!config?.accounts.enabled || loading) return null

  if (!user) {
    return (
      <Link
        to="/entrar"
        onClick={onNavigate}
        className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-surface-muted"
      >
        {t('auth.signIn.title')}
      </Link>
    )
  }

  return (
    <Link
      to="/perfil"
      onClick={onNavigate}
      aria-label={t('profile.open', { name: user.displayName })}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 font-semibold hover:bg-surface-muted"
    >
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-full bg-primary text-sm text-primary-contrast"
      >
        {user.displayName.slice(0, 1).toUpperCase()}
      </span>
      <span className="max-w-32 truncate">{user.displayName}</span>
    </Link>
  )
}
