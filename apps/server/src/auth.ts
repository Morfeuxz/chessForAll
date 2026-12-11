import { usernameSchema } from '@chessforall/shared'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { anonymous, username } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import type { Config } from './config.ts'
import * as schema from './db/schema.ts'

// Any Drizzle PostgreSQL database: postgres.js in production, PGlite in tests.
export type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>

/**
 * Accounts with Better Auth: e-mail + password with a username, guests as
 * anonymous users, and GitHub/Google sign-in when their keys are configured.
 * Routes live under /api/auth/* (see docs/api-contract.md).
 */
export function createAuth(config: Config, db: AppDb) {
  const { github, google } = config.oauth
  return betterAuth({
    appName: 'chessForAll',
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    trustedOrigins: config.corsOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // E-mail confirmation needs an e-mail sender; it comes in a later task.
      requireEmailVerification: false,
    },
    socialProviders: {
      ...(github ? { github: { clientId: github.clientId, clientSecret: github.clientSecret } } : {}),
      ...(google ? { google: { clientId: google.clientId, clientSecret: google.clientSecret } } : {}),
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh the expiry once a day
    },
    rateLimit: { enabled: config.rateLimit },
    advanced: {
      // Secure (HTTPS-only) cookies in production; HttpOnly and SameSite=Lax always.
      useSecureCookies: config.isProduction,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 20,
        // Same rules as the sign-up form (packages/shared/src/accountForms.ts).
        usernameValidator: (value) => usernameSchema.safeParse(value).success,
      }),
      anonymous({
        emailDomainName: 'guest.chessforall.invalid',
        generateName: () => `Guest${Math.floor(1000 + Math.random() * 9000)}`,
        // A guest who creates an account keeps the games played as a guest.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          const from = anonymousUser.user.id
          const to = newUser.user.id
          await db.update(schema.games).set({ whiteId: to }).where(eq(schema.games.whiteId, from))
          await db.update(schema.games).set({ blackId: to }).where(eq(schema.games.blackId, from))
          // And the lessons done as a guest (the new account has none yet).
          await db.update(schema.lessonProgress).set({ userId: to }).where(eq(schema.lessonProgress.userId, from))
        },
      }),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
