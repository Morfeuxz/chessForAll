/** Better Auth error codes we translate; anything else shows a generic message. */
const KNOWN = new Set([
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_USERNAME_OR_PASSWORD',
  'USER_ALREADY_EXISTS',
  'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
  'USERNAME_IS_ALREADY_TAKEN',
  'USERNAME_TOO_SHORT',
  'USERNAME_TOO_LONG',
  'INVALID_USERNAME',
  'PASSWORD_TOO_SHORT',
  'PASSWORD_TOO_LONG',
  'INVALID_EMAIL',
])

/** i18n key for an auth error. */
export function authErrorKey(error: { code?: string; status?: number } | null | undefined): string {
  if (error?.status === 429) return 'auth.errors.TOO_MANY_REQUESTS'
  if (error?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') return 'auth.errors.USER_ALREADY_EXISTS'
  if (error?.code && KNOWN.has(error.code)) return `auth.errors.${error.code}`
  return 'auth.errors.generic'
}
