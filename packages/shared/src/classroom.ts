import type { ClassVisibility } from './classSafety.ts'

export const CLASS_TITLE_MAX_LENGTH = 80
/** Most arrows the teacher can draw at once. */
export const CLASS_MAX_ARROWS = 12
/** Most invited students in a closed class. */
export const CLASS_MAX_INVITES = 30
/** Chat lines kept in the room state for people who join late. */
export const CLASS_CHAT_HISTORY = 50

export type ClassStatus = 'live' | 'ended'

/** A class, as the list and the room show it. */
export interface ClassInfo {
  id: string
  title: string
  teacher: string
  visibility: ClassVisibility
  status: ClassStatus
  /** ISO 8601. */
  createdAt: string
  /** People in the room now (live classes). */
  present: number
}

export interface ClassChatMessage {
  id: string
  username: string
  /** Text after the filter. */
  text: string
  /** Epoch ms. */
  at: number
  /** Written by the teacher. */
  teacher: boolean
}

/** Everything a member of the room needs; sent on join and after each change. */
export interface ClassroomState {
  info: ClassInfo
  fen: string
  lastMove: { from: string; to: string } | null
  arrows: [string, string][]
  /** Besides the teacher, the student who may move now (username), or null. */
  turn: string | null
  /** Usernames in the room, teacher first. */
  present: string[]
  chat: ClassChatMessage[]
}

/** POST /api/classes */
export interface CreateClassRequest {
  title: string
  visibility: ClassVisibility
  /** Usernames invited to a closed class (ignored for open ones). */
  invited?: string[]
}

/** GET /api/classes */
export interface ClassesResponse {
  classes: ClassInfo[]
}

export interface ClassIdPayload {
  classId: string
}
export interface ClassMovePayload extends ClassIdPayload {
  uci: string
}
export interface ClassPositionPayload extends ClassIdPayload {
  fen: string
}
export interface ClassArrowsPayload extends ClassIdPayload {
  arrows: [string, string][]
}
export interface ClassTurnPayload extends ClassIdPayload {
  /** Student who may move, or null to take the turn back. */
  username: string | null
}
export interface ClassChatPayload extends ClassIdPayload {
  text: string
}
export interface ClassKickPayload extends ClassIdPayload {
  username: string
}

const SQUARE = /^[a-h][1-8]$/

/** Keeps only well-formed arrows, at most CLASS_MAX_ARROWS; null when the list is not an array. */
export function cleanArrows(value: unknown): [string, string][] | null {
  if (!Array.isArray(value)) return null
  const arrows: [string, string][] = []
  for (const arrow of value) {
    if (!Array.isArray(arrow) || arrow.length !== 2) return null
    const [from, to] = arrow as unknown[]
    if (typeof from !== 'string' || typeof to !== 'string' || !SQUARE.test(from) || !SQUARE.test(to) || from === to) return null
    arrows.push([from, to])
  }
  return arrows.length <= CLASS_MAX_ARROWS ? arrows : null
}
