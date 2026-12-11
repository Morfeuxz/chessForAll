import type { FriendInfo, FriendRequestInfo, FriendsResponse, FriendshipStatus } from '@chessforall/shared'
import { and, eq, inArray, or } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'

const pair = (a: string, b: string) =>
  or(
    and(eq(schema.friendships.userId, a), eq(schema.friendships.friendId, b)),
    and(eq(schema.friendships.userId, b), eq(schema.friendships.friendId, a)),
  )

/** How `me` relates to `other`. */
export async function friendshipStatus(db: AppDb, me: string, other: string): Promise<FriendshipStatus> {
  const [row] = await db.select().from(schema.friendships).where(pair(me, other))
  if (!row) return 'none'
  if (row.acceptedAt) return 'friends'
  return row.userId === me ? 'outgoing' : 'incoming'
}

/**
 * Asks `other` to be friends. When `other` had already asked `me`, this
 * accepts instead. Asking again changes nothing.
 */
export async function requestFriendship(db: AppDb, me: string, other: string): Promise<FriendshipStatus> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(schema.friendships).where(pair(me, other)).for('update')
    if (!row) {
      await tx.insert(schema.friendships).values({ userId: me, friendId: other }).onConflictDoNothing()
      return 'outgoing'
    }
    if (row.acceptedAt) return 'friends'
    if (row.userId === me) return 'outgoing'
    await tx
      .update(schema.friendships)
      .set({ acceptedAt: new Date() })
      .where(and(eq(schema.friendships.userId, other), eq(schema.friendships.friendId, me)))
    return 'friends'
  })
}

/** Ends a friendship, or cancels or declines a request. */
export async function removeFriendship(db: AppDb, me: string, other: string): Promise<void> {
  await db.delete(schema.friendships).where(pair(me, other))
}

export async function listFriends(db: AppDb, me: string, isOnline: (userId: string) => boolean): Promise<FriendsResponse> {
  const rows = await db
    .select()
    .from(schema.friendships)
    .where(or(eq(schema.friendships.userId, me), eq(schema.friendships.friendId, me)))
  const otherOf = (row: (typeof rows)[number]) => (row.userId === me ? row.friendId : row.userId)
  const ids = rows.map(otherOf)
  const users = ids.length ? await db.select().from(schema.users).where(inArray(schema.users.id, ids)) : []
  const nameOf = new Map(users.map((u) => [u.id, u.displayUsername ?? u.username ?? u.name]))

  const friends: FriendInfo[] = []
  const incoming: FriendRequestInfo[] = []
  const outgoing: FriendRequestInfo[] = []
  for (const row of rows) {
    const id = otherOf(row)
    const username = nameOf.get(id) ?? '?'
    if (row.acceptedAt) friends.push({ id, username, online: isOnline(id), since: row.acceptedAt.toISOString() })
    else (row.userId === me ? outgoing : incoming).push({ id, username, at: row.createdAt.toISOString() })
  }
  friends.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username))
  return { friends, incoming, outgoing }
}
