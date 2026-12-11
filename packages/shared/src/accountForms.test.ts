import { describe, expect, it } from 'vitest'
import {
  emailSchema,
  passwordSchema,
  signInSchema,
  signUpSchema,
  usernameSchema,
} from './accountForms.ts'

describe('usernameSchema', () => {
  it('accepts usernames with letters, numbers, dots, and underscores', () => {
    expect(usernameSchema.safeParse('chess.player_7').success).toBe(true)
  })

  it('rejects usernames shorter than three characters', () => {
    expect(usernameSchema.safeParse('ab').success).toBe(false)
  })

  it('rejects usernames longer than twenty characters', () => {
    expect(usernameSchema.safeParse('a'.repeat(21)).success).toBe(false)
  })

  it('rejects accented letters and unsupported characters', () => {
    expect(usernameSchema.safeParse('jogador-á').success).toBe(false)
    expect(usernameSchema.safeParse('player-name').success).toBe(false)
  })

  it('rejects usernames starting or ending with a dot or underscore', () => {
    for (const username of ['.player', '_player', 'player.', 'player_']) {
      expect(usernameSchema.safeParse(username).success).toBe(false)
    }
  })
})

describe('emailSchema', () => {
  it('accepts a valid email address', () => {
    expect(emailSchema.safeParse('player@example.com').success).toBe(true)
  })

  it('rejects invalid email addresses', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false)
  })

  it('rejects email addresses longer than 254 characters', () => {
    const email = `${'a'.repeat(243)}@example.com`

    expect(email.length).toBe(255)
    expect(emailSchema.safeParse(email).success).toBe(false)
  })
})

describe('passwordSchema', () => {
  it('accepts passwords between eight and 128 characters', () => {
    expect(passwordSchema.safeParse('12345678').success).toBe(true)
    expect(passwordSchema.safeParse('p'.repeat(128)).success).toBe(true)
  })

  it('rejects passwords shorter than eight characters', () => {
    expect(passwordSchema.safeParse('1234567').success).toBe(false)
  })

  it('rejects passwords longer than 128 characters', () => {
    expect(passwordSchema.safeParse('p'.repeat(129)).success).toBe(false)
  })
})

describe('signUpSchema', () => {
  const validInput = {
    name: '  Chess Player  ',
    username: 'chess_player',
    email: 'player@example.com',
    password: 'strong-password',
    confirmPassword: 'strong-password',
  }

  it('accepts valid sign-up data and trims the display name', () => {
    const result = signUpSchema.safeParse(validInput)

    expect(result.success).toBe(true)
    if (result.success) expect(result.data.name).toBe('Chess Player')
  })

  it('rejects a name that is empty after trimming', () => {
    expect(signUpSchema.safeParse({ ...validInput, name: '   ' }).success).toBe(false)
  })

  it('rejects names longer than fifty characters after trimming', () => {
    expect(signUpSchema.safeParse({ ...validInput, name: 'n'.repeat(51) }).success).toBe(false)
  })

  it('reports a password confirmation mismatch on confirmPassword', () => {
    const result = signUpSchema.safeParse({ ...validInput, confirmPassword: 'different-password' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.path[0] === 'confirmPassword' && issue.message === 'validation.password.mismatch',
        ),
      ).toBe(true)
    }
  })
})

describe('signInSchema', () => {
  it('accepts an email address as the login identifier', () => {
    expect(signInSchema.safeParse({ login: 'player@example.com', password: 'strong-password' }).success).toBe(true)
  })

  it('accepts a username as the login identifier', () => {
    expect(signInSchema.safeParse({ login: 'chess_player', password: 'strong-password' }).success).toBe(true)
  })

  it('rejects a login identifier that is neither an email nor a username', () => {
    expect(signInSchema.safeParse({ login: 'bad login!', password: 'strong-password' }).success).toBe(false)
  })

  it('rejects an empty login identifier', () => {
    expect(signInSchema.safeParse({ login: '   ', password: 'strong-password' }).success).toBe(false)
  })
})
