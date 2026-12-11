import { describe, expect, it } from 'vitest'
import { authErrorKey } from './errors'

describe('authErrorKey', () => {
  it('maps known codes, rate limits and unknown errors', () => {
    expect(authErrorKey({ code: 'USERNAME_IS_ALREADY_TAKEN' })).toBe('auth.errors.USERNAME_IS_ALREADY_TAKEN')
    expect(authErrorKey({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' })).toBe('auth.errors.USER_ALREADY_EXISTS')
    expect(authErrorKey({ status: 429 })).toBe('auth.errors.TOO_MANY_REQUESTS')
    expect(authErrorKey({ code: 'SOMETHING_NEW' })).toBe('auth.errors.generic')
    expect(authErrorKey(null)).toBe('auth.errors.generic')
  })
})
