import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { authClient } from './client'
import { useServerConfig } from './useServerConfig'

/** GitHub/Google buttons, only for the providers the server has keys for. */
export function SocialButtons() {
  const { t } = useTranslation()
  const { config } = useServerConfig()
  const providers = config?.accounts.providers ?? []
  if (providers.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {providers.map((provider) => (
        <Button
          key={provider}
          variant="secondary"
          onClick={() => void authClient.signIn.social({ provider, callbackURL: `${window.location.origin}/perfil` })}
        >
          {t(`auth.social.${provider}`)}
        </Button>
      ))}
      <p className="my-2 text-center text-xs text-text-muted">{t('auth.or')}</p>
    </div>
  )
}
