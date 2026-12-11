import { z } from 'zod'

export const usernameSchema = z
  .string()
  .min(3, { error: 'validation.username.tooShort' })
  .max(20, { error: 'validation.username.tooLong' })
  .regex(/^[A-Za-z0-9_.]+$/, { error: 'validation.username.invalidCharacters' })
  .refine((value) => !/^[._]|[._]$/.test(value), {
    error: 'validation.username.invalidBoundary',
  })

export const emailSchema = z
  .string()
  .max(254, { error: 'validation.email.tooLong' })
  .email({ error: 'validation.email.invalid' })

export const passwordSchema = z
  .string()
  .min(8, { error: 'validation.password.tooShort' })
  .max(128, { error: 'validation.password.tooLong' })

const nameSchema = z
  .string()
  .trim()
  .min(1, { error: 'validation.name.required' })
  .max(50, { error: 'validation.name.tooLong' })

const loginSchema = z
  .string()
  .trim()
  .min(1, { error: 'validation.login.required' })
  .refine(
    (value) => emailSchema.safeParse(value).success || usernameSchema.safeParse(value).success,
    { error: 'validation.login.invalid' },
  )

export const signUpSchema = z
  .object({
    name: nameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    error: 'validation.password.mismatch',
  })

export const signInSchema = z.object({
  login: loginSchema,
  password: passwordSchema,
})

export type SignUpInput = z.infer<typeof signUpSchema>
export type SignInInput = z.infer<typeof signInSchema>
