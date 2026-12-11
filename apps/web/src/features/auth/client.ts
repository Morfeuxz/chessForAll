import { anonymousClient, usernameClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

/**
 * Better Auth client. The API is on the same origin (Vite proxies /api in
 * development), so no base URL is needed.
 */
export const authClient = createAuthClient({
  basePath: '/api/auth',
  plugins: [usernameClient(), anonymousClient()],
})
