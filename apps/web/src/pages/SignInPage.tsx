import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { signInSchema } from '@chessforall/shared'
import { Button, TextField } from '../components/ui'
import { AuthCard, FormError } from '../features/auth/AuthCard'
import { authClient } from '../features/auth/client'
import { authErrorKey } from '../features/auth/errors'
import { SocialButtons } from '../features/auth/SocialButtons'

/** Entrar: com e-mail ou username e senha, rede social, ou como convidado. */
export function SignInPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = signInSchema.safeParse({ login, password })
    if (!parsed.success) {
      setErrorKey(parsed.error.issues[0]?.message ?? 'auth.errors.generic')
      return
    }
    setBusy(true)
    setErrorKey(null)
    const value = parsed.data.login
    const { error } = value.includes('@')
      ? await authClient.signIn.email({ email: value, password })
      : await authClient.signIn.username({ username: value, password })
    setBusy(false)
    if (error) setErrorKey(authErrorKey(error))
    else void navigate('/jogar')
  }

  async function playAsGuest() {
    setBusy(true)
    setErrorKey(null)
    const { error } = await authClient.signIn.anonymous()
    setBusy(false)
    if (error) setErrorKey(authErrorKey(error))
    else void navigate('/jogar')
  }

  return (
    <AuthCard title={t('auth.signIn.title')}>
      <SocialButtons />
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label={t('auth.fields.login')}
          name="login"
          autoComplete="username"
          required
          value={login}
          onChange={(e) => setLogin(e.target.value)}
        />
        <TextField
          label={t('auth.fields.password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FormError messageKey={errorKey} />
        <Button type="submit" disabled={busy}>
          {t('auth.signIn.submit')}
        </Button>
      </form>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => void playAsGuest()} disabled={busy}>
        {t('auth.signIn.guest')}
      </Button>
      <p className="mt-4 text-center text-sm text-text-muted">
        {t('auth.signIn.noAccount')}{' '}
        <Link to="/cadastro" className="font-semibold text-primary hover:underline">
          {t('auth.signUp.title')}
        </Link>
      </p>
    </AuthCard>
  )
}
