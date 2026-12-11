import type { ChallengeRequest, CreateGameResponse, FriendshipResponse, FriendshipStatus } from '@chessforall/shared'

const path = (username: string) => `/api/friends/${encodeURIComponent(username)}`

/** Asks for friendship (or accepts a request from that member). */
export async function addFriend(username: string): Promise<FriendshipStatus | null> {
  const response = await fetch(path(username), { method: 'POST' }).catch(() => null)
  return response?.ok ? ((await response.json()) as FriendshipResponse).status : null
}

/** Ends a friendship, or cancels or declines a request. */
export async function removeFriend(username: string): Promise<boolean> {
  const response = await fetch(path(username), { method: 'DELETE' }).catch(() => null)
  return response?.ok ?? false
}

/** Challenges a friend; answers the new game's id. */
export async function challengeFriend(username: string, request: ChallengeRequest): Promise<string | null> {
  const response = await fetch(`${path(username)}/challenge`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  }).catch(() => null)
  return response?.ok ? ((await response.json()) as CreateGameResponse).id : null
}
