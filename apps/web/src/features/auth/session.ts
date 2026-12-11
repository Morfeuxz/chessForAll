import { authClient } from './client'

export interface CurrentUser {
  id: string
  /** Null for guests. */
  username: string | null
  displayName: string
  email: string | null
  isGuest: boolean
}

/** The signed-in user (or guest), from the Better Auth session. */
export function useCurrentUser(): { user: CurrentUser | null; loading: boolean } {
  const { data, isPending, isRefetching } = authClient.useSession()
  if (!data) return { user: null, loading: isPending || isRefetching }
  const u = data.user
  const isGuest = u.isAnonymous === true
  const username = isGuest ? null : (u.displayUsername ?? u.username ?? null)
  return {
    loading: false,
    user: {
      id: u.id,
      username,
      displayName: isGuest ? u.name : (username ?? u.name),
      email: isGuest ? null : u.email,
      isGuest,
    },
  }
}
