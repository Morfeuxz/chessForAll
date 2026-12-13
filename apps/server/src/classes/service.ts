import {
  type ApiError,
  CHAT_RATE_LIMIT,
  CHAT_RATE_WINDOW_MS,
  CLASS_CHAT_HISTORY,
  CLASS_MAX_DAYS_AHEAD,
  CLASS_MAX_MINUTES,
  CLASS_MIN_MINUTES,
  CLASS_REVIEW_MAX_LENGTH,
  type ClassReviewRequest,
  CLASS_MAX_INVITES,
  CLASS_TITLE_MAX_LENGTH,
  CLASS_VISIBILITIES,
  type ClassChatMessage,
  type ClassInfo,
  type ClassMediaAccess,
  type ClassroomState,
  type ClassVisibility,
  type CreateClassRequest,
  censorChat,
  classAccess,
  cleanArrows,
  cleanChatText,
} from '@chessforall/shared'
import { Chess, validateFen } from 'chess.js'
import { and, asc, count, desc, eq, gt, inArray, or } from 'drizzle-orm'
import type { AppDb } from '../auth.ts'
import * as schema from '../db/schema.ts'
import { newGameId } from '../games/ids.ts'
import { eitherBlocked } from '../moderation/store.ts'
import { ageGroupOf } from '../users/age.ts'
import { type MediaGateway, type MediaRights, mediaRoom } from './media.ts'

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
  startsAt: Date | null
  durationMinutes: number | null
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
  /** Voice and video (LiveKit); without it classes have only the board and the chat. */
  media?: MediaGateway | null
  /** Reports a failed call to LiveKit (the class goes on without it). */
  warn?: (message: string, error: unknown) => void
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

  /** Calls LiveKit without holding up the class. */
  #withMedia(work: (media: MediaGateway) => Promise<void>) {
    const media = this.#deps.media
    if (media) void work(media).catch((error: unknown) => this.#deps.warn?.('LiveKit call failed', error))
  }

  /**
   * The teacher talks and shows the camera. Students never send video; they talk
   * only in closed classes (all adults) and only with the turn. Open classes may
   * have minors: there students use the chat (docs/aulas-seguranca.md).
   */
  #rights(live: LiveClass, userId: string): MediaRights {
    if (userId === live.teacher.id) return { camera: true, speak: true }
    return { camera: false, speak: live.visibility === 'closed' && live.turn === userId }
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
      startsAt: row.startsAt,
      durationMinutes: row.durationMinutes,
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
      startsAt: live.startsAt?.toISOString() ?? null,
      durationMinutes: live.durationMinutes,
      signups: 0,
      signedUp: false,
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
    let startsAt: Date | null = null
    let durationMinutes: number | null = null
    if (request.startsAt !== undefined) {
      startsAt = typeof request.startsAt === 'string' ? new Date(request.startsAt) : new Date(Number.NaN)
      const ahead = startsAt.getTime() - this.#now()
      if (Number.isNaN(ahead) || ahead < 0 || ahead > CLASS_MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) {
        return fail('bad_request', `startsAt must be in the next ${CLASS_MAX_DAYS_AHEAD} days`)
      }
      durationMinutes = request.durationMinutes ?? 60
      if (!Number.isInteger(durationMinutes) || durationMinutes < CLASS_MIN_MINUTES || durationMinutes > CLASS_MAX_MINUTES) {
        return fail('bad_request', `durationMinutes must be from ${CLASS_MIN_MINUTES} to ${CLASS_MAX_MINUTES}`)
      }
    }
    const id = newGameId()
    await this.#deps.db.insert(schema.classes).values({
      id,
      teacherId: teacher.id,
      title,
      visibility,
      invited: found.map((f) => f.id),
      status: startsAt ? 'scheduled' : 'live',
      startsAt,
      durationMinutes,
      startedAt: startsAt ? null : new Date(this.#now()),
    })
    await this.#log(id, teacher.id, 'create', { title, visibility, invited: found.map((f) => f.username) })
    return ok({ id })
  }

  /**
   * Live classes and the coming scheduled ones this user can see: open ones,
   * plus closed ones they teach or were invited to. Live first, then by start.
   */
  async list(userId: string | null): Promise<ClassInfo[]> {
    const recent = new Date(this.#now() - 6 * 60 * 60 * 1000)
    const rows = await this.#deps.db
      .select({ c: schema.classes, teacher: schema.users })
      .from(schema.classes)
      .innerJoin(schema.users, eq(schema.users.id, schema.classes.teacherId))
      .where(or(eq(schema.classes.status, 'live'), and(eq(schema.classes.status, 'scheduled'), gt(schema.classes.startsAt, recent))))
      .orderBy(desc(schema.classes.status), asc(schema.classes.startsAt), desc(schema.classes.createdAt))
      .limit(100)
    const visible = rows.filter(
      ({ c }) => c.visibility === 'open' || (userId !== null && (c.teacherId === userId || c.invited.includes(userId))),
    )
    const ids = visible.map(({ c }) => c.id)
    const counts = ids.length
      ? await this.#deps.db
          .select({ classId: schema.classSignups.classId, n: count() })
          .from(schema.classSignups)
          .where(inArray(schema.classSignups.classId, ids))
          .groupBy(schema.classSignups.classId)
      : []
    const mine = ids.length && userId
      ? await this.#deps.db
          .select({ classId: schema.classSignups.classId })
          .from(schema.classSignups)
          .where(and(inArray(schema.classSignups.classId, ids), eq(schema.classSignups.userId, userId)))
      : []
    const countOf = new Map(counts.map((c) => [c.classId, c.n]))
    const signed = new Set(mine.map((m) => m.classId))
    return visible.map(({ c, teacher }) => ({
      id: c.id,
      title: c.title,
      teacher: teacher.displayUsername ?? teacher.username ?? teacher.name,
      visibility: c.visibility as ClassVisibility,
      status: c.status as ClassInfo['status'],
      createdAt: c.createdAt.toISOString(),
      present: this.#live.get(c.id)?.present.size ?? 0,
      startsAt: c.startsAt?.toISOString() ?? null,
      durationMinutes: c.durationMinutes,
      signups: countOf.get(c.id) ?? 0,
      signedUp: signed.has(c.id),
    }))
  }

  async #row(classId: unknown) {
    if (typeof classId !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(classId)) return null
    const [row] = await this.#deps.db.select().from(schema.classes).where(eq(schema.classes.id, classId))
    return row ?? null
  }

  /** Signs up for a scheduled open class (closed classes already have their invited list). */
  async signUp(classId: string, userId: string | null, signUp: boolean): Promise<ClassResult> {
    const member = await this.#member(userId)
    if (!member) return fail('unauthorized', 'Classes need an account')
    const row = await this.#row(classId)
    if (!row || row.status === 'ended') return fail('not_found', 'Class not found or already over')
    if (!signUp) {
      await this.#deps.db
        .delete(schema.classSignups)
        .where(and(eq(schema.classSignups.classId, row.id), eq(schema.classSignups.userId, member.id)))
      return ok(undefined)
    }
    if (row.teacherId === member.id) return fail('bad_request', 'You teach this class')
    if (row.removed.includes(member.id)) return fail('removed', 'The teacher removed you from this class')
    const access = classAccess(await ageGroupOf(this.#deps.db, member.id), row.visibility as ClassVisibility)
    if (access !== 'ok') return fail(access, 'You cannot join this class')
    if (row.visibility === 'closed' && !row.invited.includes(member.id)) return fail('not_invited', 'This class is for invited students')
    await this.#deps.db.insert(schema.classSignups).values({ classId: row.id, userId: member.id }).onConflictDoNothing()
    return ok(undefined)
  }

  /** The teacher opens the room of a scheduled class. */
  async start(classId: string, userId: string | null): Promise<ClassResult> {
    const row = await this.#row(classId)
    if (!row) return fail('not_found', 'Class not found')
    if (row.teacherId !== userId) return fail('forbidden', 'Only the teacher can do this')
    if (row.status !== 'scheduled') return fail('bad_request', 'The class is not scheduled')
    await this.#deps.db
      .update(schema.classes)
      .set({ status: 'live', startedAt: new Date(this.#now()), updatedAt: new Date() })
      .where(eq(schema.classes.id, row.id))
    await this.#log(row.id, userId, 'start')
    return ok(undefined)
  }

  /** A student who was in an ended class rates it (once; a new review replaces the old one). */
  async review(classId: string, userId: string | null, request: Partial<ClassReviewRequest>): Promise<ClassResult> {
    const member = await this.#member(userId)
    if (!member) return fail('unauthorized', 'Classes need an account')
    const row = await this.#row(classId)
    if (!row) return fail('not_found', 'Class not found')
    if (row.teacherId === member.id) return fail('forbidden', 'Teachers do not review their own class')
    if (row.status !== 'ended') return fail('bad_request', 'Review the class after it ends')
    if (!(await this.tookPart(row.id, member.id))) return fail('forbidden', 'Only students who were in the class review it')
    const rating = request.rating
    if (!Number.isInteger(rating) || rating! < 1 || rating! > 5) return fail('bad_request', 'rating must be 1 to 5')
    const raw = typeof request.comment === 'string' ? request.comment.replace(/\s+/g, ' ').trim() : ''
    if (raw.length > CLASS_REVIEW_MAX_LENGTH) return fail('bad_request', `comment must have up to ${CLASS_REVIEW_MAX_LENGTH} characters`)
    const values = { classId: row.id, userId: member.id, teacherId: row.teacherId, rating: rating!, comment: censorChat(raw) }
    await this.#deps.db
      .insert(schema.classReviews)
      .values(values)
      .onConflictDoUpdate({
        target: [schema.classReviews.classId, schema.classReviews.userId],
        set: { rating: values.rating, comment: values.comment, createdAt: new Date() },
      })
    return ok(undefined)
  }

  async join(classId: string, userId: string | null, socketId: string): Promise<ClassResult<ClassroomState>> {
    const member = await this.#member(userId)
    if (!member) return fail('unauthorized', 'Classes need an account')
    const live = await this.#load(classId)
    if (!live) {
      const row = await this.#row(classId)
      if (row?.status === 'scheduled') return fail('not_started', 'The class has not started yet')
      return fail('not_found', 'Class not found or already over')
    }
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
    this.#withMedia((media) => media.remove(mediaRoom(live.id), entry.username))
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
    const before = live.turn
    if (username === null) live.turn = null
    else {
      const target = [...live.present.entries()].find(([, p]) => typeof username === 'string' && p.username.toLowerCase() === username.toLowerCase())
      if (!target || target[0] === live.teacher.id) return fail('not_found', 'That student is not in the room')
      live.turn = target[0]
    }
    if (before !== live.turn && live.visibility === 'closed') {
      for (const id of [before, live.turn]) {
        const name = id ? live.present.get(id)?.username : undefined
        if (id && name) this.#withMedia((media) => media.setRights(mediaRoom(live.id), name, this.#rights(live, id)))
      }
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
    this.#withMedia((media) => media.remove(mediaRoom(live.id), entry.username))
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
    this.#withMedia((media) => media.close(mediaRoom(live.id)))
    this.#deps.evict(live.id, [...live.present.values()].flatMap((p) => [...p.sockets]), 'ended')
    return ok(undefined)
  }

  /** A ticket to the class's voice and video, for someone in the room. */
  async media(classId: string, userId: string | null): Promise<ClassResult<ClassMediaAccess>> {
    const media = this.#deps.media
    if (!media) return fail('media_unavailable', 'Voice and video are not set up on this server')
    const room = await this.#inRoom(classId, userId)
    if ('error' in room) return room
    const { live } = room
    const name = live.present.get(userId!)!.username
    const rights = this.#rights(live, userId!)
    const token = await media.token(mediaRoom(live.id), name, name, rights)
    await this.#log(live.id, userId, 'media', { ...rights })
    return ok({ url: media.publicUrl, token, canCamera: rights.camera, canSpeak: rights.speak })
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
