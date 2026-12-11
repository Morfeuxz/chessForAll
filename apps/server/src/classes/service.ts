import {
  type ApiError,
  CHAT_RATE_LIMIT,
  CHAT_RATE_WINDOW_MS,
  CLASS_CHAT_HISTORY,
  CLASS_MAX_INVITES,
  CLASS_TITLE_MAX_LENGTH,
  CLASS_VISIBILITIES,
  type ClassChatMessage,
  type ClassInfo,
  type ClassroomState,
  type ClassVisibility,
  type CreateClassRequest,
  censorChat,
  classAccess,
  cleanArrows,
  cleanChatText,
} from '@chessforall/shared'
import { Chess, validateFen } from 'chess.js'
import { and, desc, eq, inArray } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { newGameId } from '../games/ids.ts'
import { eitherBlocked } from '../moderation/store.ts'
import { ageGroupOf } from '../users/age.ts'

export type ClassResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ApiError }

const ok = <T>(data: T): ClassResult<T> => ({ ok: true, data })
const fail = (code: ApiError['code'], message: string): { ok: false; error: ApiError } => ({ ok: false, error: { code, message } })

interface Member {
  id: string
  username: string
}

interface LiveClass {
  id: string
  title: string
  visibility: ClassVisibility
  teacher: Member
  createdAt: Date
  invited: Set<string>
  removed: Set<string>
  chess: Chess
  lastMove: { from: string; to: string } | null
  arrows: [string, string][]
  /** User id of the student holding the turn. */
  turn: string | null
  /** Connections in the room per user. */
  present: Map<string, { username: string; sockets: Set<string> }>
  chat: ClassChatMessage[]
}

export interface ClassroomDeps {
  db: AppDb
  /** Sends the new state to everyone in the room. */
  broadcast: (classId: string, state: ClassroomState) => void
  /** Takes these connections out of the room and tells them why. */
  evict: (classId: string, socketIds: string[], reason: 'removed' | 'ended') => void
  now?: () => number
}

/**
 * Live class rooms. The teacher (an approved volunteer) leads the board;
 * students join under the rules of docs/aulas-seguranca.md. Every action is
 * written to class_event for the moderators.
 */
export class ClassroomService {
  readonly #deps: ClassroomDeps
  readonly #live = new Map<string, LiveClass>()
  readonly #recentChat = new Map<string, number[]>()

  constructor(deps: ClassroomDeps) {
    this.#deps = deps
  }

  #now(): number {
    return this.#deps.now?.() ?? Date.now()
  }

  async #member(userId: string | null): Promise<Member | null> {
    if (!userId) return null
    const [row] = await this.#deps.db.select().from(schema.users).where(eq(schema.users.id, userId))
    if (!row || row.isAnonymous) return null
    return { id: row.id, username: row.displayUsername ?? row.username ?? row.name }
  }

  async #isTeacher(userId: string): Promise<boolean> {
    const [row] = await this.#deps.db
      .select({ status: schema.teachers.status })
      .from(schema.teachers)
      .where(eq(schema.teachers.userId, userId))
    return row?.status === 'approved'
  }

  async #log(classId: string, userId: string | null, kind: string, data: Record<string, unknown> = {}) {
    await this.#deps.db.insert(schema.classEvents).values({ id: newGameId(), classId, userId, kind, data })
  }

  /** The live class, loaded from the database after a restart. */
  async #load(classId: string): Promise<LiveClass | null> {
    const cached = this.#live.get(classId)
    if (cached) return cached
    if (typeof classId !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(classId)) return null
    const [row] = await this.#deps.db.select().from(schema.classes).where(eq(schema.classes.id, classId))
    if (!row || row.status !== 'live') return null
    const teacher = await this.#member(row.teacherId)
    if (!teacher) return null
    const chatRows = await this.#deps.db
      .select()
      .from(schema.classEvents)
      .where(and(eq(schema.classEvents.classId, classId), eq(schema.classEvents.kind, 'chat')))
      .orderBy(desc(schema.classEvents.createdAt))
      .limit(CLASS_CHAT_HISTORY)
    const live: LiveClass = {
      id: row.id,
      title: row.title,
      visibility: row.visibility as ClassVisibility,
      teacher,
      createdAt: row.createdAt,
      invited: new Set(row.invited),
      removed: new Set(row.removed),
      chess: new Chess(row.fen),
      lastMove: null,
      arrows: [],
      turn: null,
      present: new Map(),
      chat: chatRows.reverse().map((r) => (r.data as { message: ClassChatMessage }).message),
    }
    this.#live.set(classId, live)
    return live
  }

  #info(live: LiveClass): ClassInfo {
    return {
      id: live.id,
      title: live.title,
      teacher: live.teacher.username,
      visibility: live.visibility,
      status: 'live',
      createdAt: live.createdAt.toISOString(),
      present: live.present.size,
    }
  }

  #state(live: LiveClass): ClassroomState {
    const present = [...live.present.entries()]
      .sort(([a], [b]) => (a === live.teacher.id ? -1 : b === live.teacher.id ? 1 : 0))
      .map(([, p]) => p.username)
    return {
      info: this.#info(live),
      fen: live.chess.fen(),
      lastMove: live.lastMove,
      arrows: live.arrows,
      turn: live.turn ? (live.present.get(live.turn)?.username ?? null) : null,
      present,
      chat: live.chat,
    }
  }

  #publish(live: LiveClass) {
    this.#deps.broadcast(live.id, this.#state(live))
  }

  async #savePosition(live: LiveClass) {
    await this.#deps.db
      .update(schema.classes)
      .set({ fen: live.chess.fen(), updatedAt: new Date() })
      .where(eq(schema.classes.id, live.id))
  }

  /** Opens a class. Only approved teachers. */
  async create(userId: string | null, request: Partial<CreateClassRequest>): Promise<ClassResult<{ id: string }>> {
    const teacher = await this.#member(userId)
    if (!teacher) return fail('unauthorized', 'Create an account first')
    if (!(await this.#isTeacher(teacher.id))) return fail('forbidden', 'Only approved teachers open classes')
    const title = typeof request.title === 'string' ? request.title.replace(/\s+/g, ' ').trim() : ''
    if (title.length < 3 || title.length > CLASS_TITLE_MAX_LENGTH) return fail('bad_request', `title must have 3 to ${CLASS_TITLE_MAX_LENGTH} characters`)
    const visibility = request.visibility
    if (!visibility || !(CLASS_VISIBILITIES as readonly string[]).includes(visibility)) return fail('bad_request', 'visibility must be open or closed')
    const names = visibility === 'closed' ? (request.invited ?? []) : []
    if (!Array.isArray(names) || names.length > CLASS_MAX_INVITES || !names.every((n) => typeof n === 'string')) {
      return fail('bad_request', `invited must list up to ${CLASS_MAX_INVITES} usernames`)
    }
    const lower = [...new Set(names.map((n) => n.toLowerCase()))]
    const found = lower.length
      ? await this.#deps.db
          .select({ id: schema.users.id, username: schema.users.username })
          .from(schema.users)
          .where(and(inArray(schema.users.username, lower), eq(schema.users.isAnonymous, false)))
      : []
    if (found.length !== lower.length) {
      const known = new Set(found.map((f) => f.username))
      return fail('not_found', `Unknown members: ${lower.filter((n) => !known.has(n)).join(', ')}`)
    }
    const id = newGameId()
    await this.#deps.db.insert(schema.classes).values({
      id,
      teacherId: teacher.id,
      title,
      visibility,
      invited: found.map((f) => f.id),
    })
    await this.#log(id, teacher.id, 'create', { title, visibility, invited: found.map((f) => f.username) })
    return ok({ id })
  }

  /** Live classes this user can see: open ones, plus closed ones they teach or were invited to. */
  async list(userId: string | null): Promise<ClassInfo[]> {
    const rows = await this.#deps.db
      .select({ c: schema.classes, teacher: schema.users })
      .from(schema.classes)
      .innerJoin(schema.users, eq(schema.users.id, schema.classes.teacherId))
      .where(eq(schema.classes.status, 'live'))
      .orderBy(desc(schema.classes.createdAt))
      .limit(100)
    return rows
      .filter(({ c }) => c.visibility === 'open' || (userId !== null && (c.teacherId === userId || c.invited.includes(userId))))
      .map(({ c, teacher }) => ({
        id: c.id,
        title: c.title,
        teacher: teacher.displayUsername ?? teacher.username ?? teacher.name,
        visibility: c.visibility as ClassVisibility,
        status: 'live' as const,
        createdAt: c.createdAt.toISOString(),
        present: this.#live.get(c.id)?.present.size ?? 0,
      }))
  }

  async join(classId: string, userId: string | null, socketId: string): Promise<ClassResult<ClassroomState>> {
    const member = await this.#member(userId)
    if (!member) return fail('unauthorized', 'Classes need an account')
    const live = await this.#load(classId)
    if (!live) return fail('not_found', 'Class not found or already over')
    if (member.id !== live.teacher.id) {
      if (live.removed.has(member.id)) return fail('removed', 'The teacher removed you from this class')
      const access = classAccess(await ageGroupOf(this.#deps.db, member.id), live.visibility)
      if (access !== 'ok') return fail(access, 'You cannot join this class')
      if (live.visibility === 'closed' && !live.invited.has(member.id)) return fail('not_invited', 'This class is for invited students')
      if (await eitherBlocked(this.#deps.db, member.id, live.teacher.id)) return fail('forbidden', 'You cannot join this class')
    }
    const entry = live.present.get(member.id) ?? { username: member.username, sockets: new Set<string>() }
    const first = entry.sockets.size === 0
    entry.sockets.add(socketId)
    live.present.set(member.id, entry)
    if (first) {
      await this.#log(live.id, member.id, 'join')
      this.#publish(live)
    }
    return ok(this.#state(live))
  }

  /** Takes a connection out (leaving or disconnecting). */
  async leave(classId: string, userId: string | null, socketId: string): Promise<ClassResult> {
    const live = this.#live.get(classId)
    if (!live || !userId) return ok(undefined)
    const entry = live.present.get(userId)
    if (!entry?.sockets.delete(socketId) || entry.sockets.size > 0) return ok(undefined)
    live.present.delete(userId)
    if (live.turn === userId) live.turn = null
    await this.#log(live.id, userId, 'leave')
    this.#publish(live)
    return ok(undefined)
  }

  /** The class and the user, when the user is in its room. */
  async #inRoom(classId: string, userId: string | null): Promise<{ live: LiveClass; teacher: boolean } | { ok: false; error: ApiError }> {
    const live = typeof classId === 'string' ? this.#live.get(classId) : undefined
    if (!live) return fail('not_found', 'Class not found or already over')
    if (!userId || !live.present.has(userId)) return fail('unauthorized', 'Join the class first')
    return { live, teacher: userId === live.teacher.id }
  }

  async #teacherOnly(classId: string, userId: string | null) {
    const room = await this.#inRoom(classId, userId)
    if ('error' in room) return room
    if (!room.teacher) return fail('forbidden', 'Only the teacher can do this')
    return room
  }

  async move(classId: string, userId: string | null, uci: unknown): Promise<ClassResult> {
    const room = await this.#inRoom(classId, userId)
    if ('error' in room) return room
    const { live, teacher } = room
    if (!teacher && live.turn !== userId) return fail('not_your_turn', 'Wait for the teacher to give you the turn')
    if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return fail('bad_request', 'Invalid move')
    try {
      const move = live.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      live.lastMove = { from: move.from, to: move.to }
    } catch {
      return fail('illegal_move', 'Illegal move')
    }
    live.arrows = []
    await this.#savePosition(live)
    await this.#log(live.id, userId, 'move', { uci, fen: live.chess.fen() })
    this.#publish(live)
    return ok(undefined)
  }

  async position(classId: string, userId: string | null, fen: unknown): Promise<ClassResult> {
    const room = await this.#teacherOnly(classId, userId)
    if ('error' in room) return room
    if (typeof fen !== 'string' || fen.length > 100 || !validateFen(fen).ok) return fail('bad_request', 'Invalid FEN')
    room.live.chess = new Chess(fen)
    room.live.lastMove = null
    room.live.arrows = []
    await this.#savePosition(room.live)
    await this.#log(room.live.id, userId, 'position', { fen })
    this.#publish(room.live)
    return ok(undefined)
  }

  async arrows(classId: string, userId: string | null, value: unknown): Promise<ClassResult> {
    const room = await this.#teacherOnly(classId, userId)
    if ('error' in room) return room
    const arrows = cleanArrows(value)
    if (!arrows) return fail('bad_request', 'Invalid arrows')
    room.live.arrows = arrows
    this.#publish(room.live)
    return ok(undefined)
  }

  async turn(classId: string, userId: string | null, username: unknown): Promise<ClassResult> {
    const room = await this.#teacherOnly(classId, userId)
    if ('error' in room) return room
    const { live } = room
    if (username === null) live.turn = null
    else {
      const target = [...live.present.entries()].find(([, p]) => typeof username === 'string' && p.username.toLowerCase() === username.toLowerCase())
      if (!target || target[0] === live.teacher.id) return fail('not_found', 'That student is not in the room')
      live.turn = target[0]
    }
    await this.#log(live.id, userId, 'turn', { username })
    this.#publish(live)
    return ok(undefined)
  }

  async chat(classId: string, userId: string | null, text: unknown): Promise<ClassResult> {
    const room = await this.#inRoom(classId, userId)
    if ('error' in room) return room
    const clean = cleanChatText(text)
    if (!clean) return fail('bad_request', 'Empty or too long message')
    const now = this.#now()
    const key = `${classId}:${userId}`
    const recent = (this.#recentChat.get(key) ?? []).filter((t) => now - t < CHAT_RATE_WINDOW_MS)
    if (recent.length >= CHAT_RATE_LIMIT) return fail('rate_limited', 'Too many messages, wait a little')
    recent.push(now)
    this.#recentChat.set(key, recent)
    const { live, teacher } = room
    const message: ClassChatMessage = {
      id: newGameId(),
      username: live.present.get(userId!)!.username,
      text: censorChat(clean),
      at: now,
      teacher,
    }
    live.chat = [...live.chat, message].slice(-CLASS_CHAT_HISTORY)
    await this.#log(live.id, userId, 'chat', { message, original: clean })
    this.#publish(live)
    return ok(undefined)
  }

  async kick(classId: string, userId: string | null, username: unknown): Promise<ClassResult> {
    const room = await this.#teacherOnly(classId, userId)
    if ('error' in room) return room
    const { live } = room
    const target = [...live.present.entries()].find(([, p]) => typeof username === 'string' && p.username.toLowerCase() === username.toLowerCase())
    if (!target || target[0] === live.teacher.id) return fail('not_found', 'That student is not in the room')
    const [targetId, entry] = target
    live.removed.add(targetId)
    live.present.delete(targetId)
    if (live.turn === targetId) live.turn = null
    await this.#deps.db.update(schema.classes).set({ removed: [...live.removed] }).where(eq(schema.classes.id, live.id))
    await this.#log(live.id, userId, 'kick', { userId: targetId, username: entry.username })
    this.#deps.evict(live.id, [...entry.sockets], 'removed')
    this.#publish(live)
    return ok(undefined)
  }

  async end(classId: string, userId: string | null): Promise<ClassResult> {
    const room = await this.#teacherOnly(classId, userId)
    if ('error' in room) return room
    const { live } = room
    await this.#deps.db
      .update(schema.classes)
      .set({ status: 'ended', endedAt: new Date(), fen: live.chess.fen() })
      .where(eq(schema.classes.id, live.id))
    await this.#log(live.id, userId, 'end')
    this.#live.delete(live.id)
    this.#deps.evict(live.id, [...live.present.values()].flatMap((p) => [...p.sockets]), 'ended')
    return ok(undefined)
  }

  /** Whether this member took part in the class (teacher or joined it), for reports. */
  async tookPart(classId: string, userId: string): Promise<boolean> {
    const [row] = await this.#deps.db.select().from(schema.classes).where(eq(schema.classes.id, classId))
    if (!row) return false
    if (row.teacherId === userId) return true
    const [joined] = await this.#deps.db
      .select({ id: schema.classEvents.id })
      .from(schema.classEvents)
      .where(and(eq(schema.classEvents.classId, classId), eq(schema.classEvents.userId, userId), eq(schema.classEvents.kind, 'join')))
      .limit(1)
    return joined !== undefined
  }
}
