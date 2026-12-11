import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerConfig } from '../auth/useServerConfig'
import { CreateOnlineGame } from './CreateOnlineGame'
import { QuickPairing } from './QuickPairing'

type Kind = 'quick' | 'byLink'

/** Online tab of /jogar: find an opponent or invite someone by link. */
export function OnlinePanel() {
  const { t } = useTranslation()
  const { config, loading } = useServerConfig()
  const [kind, setKind] = useState<Kind>('quick')

  if (loading) return null
  if (!config?.accounts.enabled) return <p className="rounded-lg bg-surface-muted p-3 text-sm">{t('online.unavailable')}</p>

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4 border-b border-border text-sm">
        {(['quick', 'byLink'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`-mb-px border-b-2 pb-2 font-semibold ${
              kind === k ? 'border-primary text-text' : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            {t(`online.${k}`)}
          </button>
        ))}
      </div>
      {kind === 'quick' ? <QuickPairing /> : <CreateOnlineGame />}
    </div>
  )
}
