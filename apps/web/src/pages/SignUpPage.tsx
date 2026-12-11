import { type ChangeEvent, type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { signUpSchema } from '@chessforall/shared'
import { Button, TextField } from '../components/ui'
import { AuthCard, FormError } from '../features/auth/AuthCard'
import { authClient } from '../features/auth/client'
import { authErrorKey } from '../features/auth/errors'
import { useCurrentUser } from '../features/auth/session'
import { SocialButtons } from '../features/auth/SocialButtons'

const USERNAME_PATTERN = '[A-Za-z0-9_.]{3,20}'

/** Criar conta. Se a pessoa estava jogando como convidada, as partidas passam para a conta nova. */
export function SignUpPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirmPassword: '' })
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (field: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }))

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = signUpSchema.safeParse({ ...form, name: form.username.trim(), email: form.email.trim() })
    if (!parsed.success) {
      setErrorKey(parsed.error.issues[0]?.message ?? 'auth.errors.generic')
      return
    }
    setBusy(true)
    setErrorKey(null)
    const { username, email, password, name } = parsed.data
    const { error } = await authClient.signUp.email({ email, password, name, username })
    setBusy(false)
    if (error) setErrorKey(authErrorKey(error))
    else void navigate('/perfil')
  }

  return (
    <AuthCard title={t('auth.signUp.title')}>
      {user?.isGuest && <p className="mb-4 rounded-lg bg-surface-muted p-3 text-sm">{t('auth.signUp.fromGuest')}</p>}
      <SocialButtons />
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label={t('auth.fields.username')}
          hint={t('auth.hints.username')}
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={20}
          pattern={USERNAME_PATTERN}
          value={form.username}
          onChange={set('username')}
        />
        <TextField
          label={t('auth.fields.email')}
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={form.email}
          onChange={set('email')}
        />
        <TextField
          label={t('auth.fields.password')}
          hint={t('auth.hints.password')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={form.password}
          onChange={set('password')}
        />
        <TextField
          label={t('auth.fields.confirmPassword')}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={set('confirmPassword')}
        />
        <FormError messageKey={errorKey} />
        <Button type="submit" disabled={busy}>
          {t('auth.signUp.submit')}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-text-muted">
        {t('auth.signUp.haveAccount')}{' '}
        <Link to="/entrar" className="font-semibold text-primary hover:underline">
          {t('auth.signIn.title')}
        </Link>
      </p>
    </AuthCard>
  )
}
