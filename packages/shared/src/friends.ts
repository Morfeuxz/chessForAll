import type { Color, TimeControl } from './game.ts'

/** How the signed-in user relates to another member. */
export type FriendshipStatus = 'none' | 'friends' | 'outgoing' | 'incoming'

export interface FriendInfo {
  id: string
  username: string
  /** Has the site open right now. */
  online: boolean
  /** ISO 8601: when the friendship was accepted. */
  since: string
}

export interface FriendRequestInfo {
  id: string
  username: string
  /** ISO 8601. */
  at: string
}

/** GET /api/friends: friends (online first), requests received and sent. */
export interface FriendsResponse {
  friends: FriendInfo[]
  incoming: FriendRequestInfo[]
  outgoing: FriendRequestInfo[]
}

/** Answer of POST and DELETE /api/friends/:username. */
export interface FriendshipResponse {
  status: FriendshipStatus
}

/** POST /api/friends/:username/challenge: a game against a friend. */
export interface ChallengeRequest {
  timeControl: TimeControl
  color: Color | 'random'
}

/** Sent to every connection of the challenged friend. Open /jogar/:gameId to accept. */
export interface ChallengeEvent {
  gameId: string
  from: { id: string; username: string }
  timeControl: TimeControl
}
