import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, Container } from '../../components/ui'
import { useServerConfig } from './useServerConfig'

type Props = {
  title: string
  children: ReactNode
}

/** Page frame for the account screens; shows a notice when the server has no accounts. */
export function AuthCard({ title, children }: Props) {
  const { t } = useTranslation()
  const { loading, config } = useServerConfig()

  useEffect(() => {
    document.title = `${title} · chessForAll`
    return () => {
      document.title = 'chessForAll'
    }
  }, [title])

  return (
    <Container className="py-10 sm:py-16">
      <Card className="mx-auto max-w-md">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {loading ? null : config?.accounts.enabled ? (
          <div className="mt-6">{children}</div>
        ) : (
          <p role="alert" className="mt-4 rounded-lg bg-surface-muted p-3 text-sm">
            {t('auth.unavailable')}
          </p>
        )}
      </Card>
    </Container>
  )
}

export function FormError({ messageKey }: { messageKey: string | null }) {
  const { t } = useTranslation()
  if (!messageKey) return null
  return (
    <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
      {t(messageKey)}
    </p>
  )
}
